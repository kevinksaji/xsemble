import "server-only";

import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";

import {
  collationRequests,
  groups,
  people,
  submissions,
  templates,
} from "@/db/schema";
import { generateRequestRef } from "@/lib/auth/tokens";
import { type Db, getDb, type Tx } from "@/lib/db";
import type { ApprovalLevel } from "@/lib/domain/approval-levels";
import { mapValuesToFields } from "@/lib/domain/copy-rows";
import { deadlineAtFromDate } from "@/lib/domain/deadline";
import type { TemplateField } from "@/lib/domain/fields";
import {
  compareOfficers,
  mismatchProblems,
  nameKey,
} from "@/lib/domain/officer";
import { checkPrefillRows, type PrefillRow } from "@/lib/domain/prefill-rows";
import { isApproved } from "@/lib/domain/review";
import {
  hasValues,
  pickFieldValues,
  type WorksheetValues,
} from "@/lib/domain/worksheet";
import { AppError, isAppError } from "@/lib/errors/app-error";
import { type ActionFailure, failure } from "@/lib/errors/result";

import { type Actor, recordAudit } from "./audit";
import { listGroupMembers } from "./groups";
import { createTemplateInTx, templateNameTaken } from "./templates";

/**
 * Launching a request and adding officers to it (2.1, 2.7, 2.10). A request goes to one group;
 * each recipient is a member of it and gets one worksheet, whose project and approvers
 * they choose themselves before submitting (3.4).
 */

type Assignment = { personId: string; name: string };

/**
 * Inside the launch transaction a refusal is thrown, not returned: a returned failure would
 * commit what came before it (a new template, say). `launchRequest` turns it back into a result.
 */
const refuse = (refused: ActionFailure): never => {
  throw new AppError(refused);
};

/**
 * The assignments for the chosen members of a group. Recipients arrive as member ids from the
 * browser, so each one is looked up in the group instead of trusted: an id from another group
 * (or none at all) refuses the whole selection.
 */
async function resolveAssignments(
  exec: Db | Tx,
  groupId: string,
  memberIds: string[],
): Promise<{ ok: true; assignments: Assignment[] } | ActionFailure> {
  const ids = [...new Set(memberIds)];
  if (ids.length === 0)
    return failure("recipients_required", { field: "memberIds" });
  const members = await listGroupMembers(exec, groupId, ids);
  if (members.length !== ids.length)
    return failure("recipients_not_in_group", { field: "memberIds" });
  return {
    ok: true,
    assignments: members.map((m) => ({ personId: m.personId, name: m.name })),
  };
}

/** Writes one Draft worksheet per assignment; the database refuses an officer twice in a request. */
async function insertSubmissions(
  tx: Tx,
  requestId: string,
  assignments: Assignment[],
  valuesFor: (assignment: Assignment) => WorksheetValues,
): Promise<number> {
  if (assignments.length === 0) return 0;
  const persons = await tx
    .select({ id: people.id, department: people.department })
    .from(people)
    .where(
      inArray(people.id, [...new Set(assignments.map((a) => a.personId))]),
    );
  const departmentOf = new Map(persons.map((p) => [p.id, p.department]));
  const inserted = await tx
    .insert(submissions)
    .values(
      assignments.map((a) => ({
        requestId,
        officerPersonId: a.personId,
        department: departmentOf.get(a.personId) ?? null,
        status: "draft" as const,
        values: valuesFor(a),
      })),
    )
    .returning({ id: submissions.id });
  return inserted.length;
}

// ─── Pre-fill sources (2.7, 2.10) ─────────────────────────────────────────────

/**
 * Where a new request's starting values come from: Excel rows (2.7) or an earlier request on the
 * same template, or on the template this one was copied from (2.10). Either way the source names
 * its officers, and the launch needs the chosen recipients to be exactly those officers.
 */
type PrefillSource = {
  /** What the messages call it: the file name or the earlier request's name. */
  name: string;
  /** Every officer the source has, by name. */
  officers: string[];
  valuesFor: (officer: string) => WorksheetValues;
  /** Extra facts for the launch audit event. */
  audit: Record<string, unknown>;
};

/** 2.7 — Excel rows, one per officer, checked against the template they are launched with. */
function loadExcelSource(
  fileName: string,
  rows: PrefillRow[],
  fields: TemplateField[],
): { ok: true; source: PrefillSource } | ActionFailure {
  const problems = checkPrefillRows(fields, rows);
  if (problems.length > 0)
    return failure("prefill_rejected", {
      params: { source: fileName },
      fieldErrors: { "": problems },
    });
  const byName = new Map(
    rows.map((r) => [nameKey(r.officer), pickFieldValues(r.values, fields)]),
  );
  return {
    ok: true,
    source: {
      name: fileName,
      officers: rows.map((r) => r.officer),
      valuesFor: (officer) => ({ ...byName.get(nameKey(officer)) }),
      audit: { importedFrom: fileName, importedRows: rows.length },
    },
  };
}

/**
 * 2.10 — an earlier request on `sourceTemplateId`: every worksheet's officer (they all count
 * towards the match) and the values of the approved ones, as that request froze them, keyed by its
 * own field ids. `fields` says how to read them.
 */
async function loadRequestSource(
  exec: Db | Tx,
  requestId: string,
  sourceTemplateId: string,
) {
  const [request] = await exec
    .select({
      id: collationRequests.id,
      ref: collationRequests.ref,
      name: collationRequests.name,
      groupId: collationRequests.groupId,
      fields: collationRequests.fields,
    })
    .from(collationRequests)
    .where(
      and(
        eq(collationRequests.id, requestId),
        eq(collationRequests.templateId, sourceTemplateId),
      ),
    );
  if (!request) return null;
  const worksheets = await exec
    .select({
      officer: people.name,
      status: submissions.status,
      values: submissions.values,
    })
    .from(submissions)
    .innerJoin(people, eq(people.id, submissions.officerPersonId))
    .where(eq(submissions.requestId, requestId))
    .orderBy(people.name);
  return {
    ...request,
    // Only an approved worksheet carries its values over; the others still count as an officer.
    rows: worksheets.map((w): PrefillRow => ({
      officer: w.officer,
      values: isApproved(w.status) ? w.values : {},
    })),
  };
}

/** The earlier request's values read onto the fields of the template being launched, by name. */
async function loadCopySource(
  tx: Tx,
  requestId: string,
  sourceTemplateId: string,
  target: TemplateField[],
): Promise<PrefillSource | null> {
  const source = await loadRequestSource(tx, requestId, sourceTemplateId);
  if (!source) return null;
  const rows = source.rows.map((r): PrefillRow => ({
    officer: r.officer,
    values: mapValuesToFields(r.values, source.fields, target),
  }));
  const byName = new Map(rows.map((r) => [nameKey(r.officer), r.values]));
  return {
    name: source.name,
    officers: rows.map((r) => r.officer),
    valuesFor: (officer) => ({ ...byName.get(nameKey(officer)) }),
    audit: {
      copiedFromRequestId: source.id,
      copiedFromRef: source.ref,
      copiedWorksheets: rows.filter((r) => hasValues(r.values, target)).length,
    },
  };
}

/** The earlier requests on a template, newest first: what "Pre-fill from" offers (2.10). */
export async function listCopySources(templateId: string) {
  return getDb()
    .select({
      ref: collationRequests.ref,
      name: collationRequests.name,
      groupId: collationRequests.groupId,
      createdAt: collationRequests.createdAt,
      approved: sql<number>`count(${submissions.id}) filter (where ${submissions.status} in ('approved', 'auto_approved'))::int`,
      officers: sql<
        string[]
      >`coalesce(array_agg(${people.name} order by ${people.name}) filter (where ${submissions.id} is not null), '{}')`,
    })
    .from(collationRequests)
    .leftJoin(submissions, eq(submissions.requestId, collationRequests.id))
    .leftJoin(people, eq(people.id, submissions.officerPersonId))
    .where(eq(collationRequests.templateId, templateId))
    .groupBy(collationRequests.id)
    .orderBy(desc(collationRequests.createdAt));
}

/**
 * 2.10 — the launch page's preview of pre-filling from the request with this ref: the request's
 * own fields and worksheet values, which the page reads onto the template as it is being edited.
 */
export async function getCopyPreview(ref: string, sourceTemplateId: string) {
  const [request] = await getDb()
    .select({ id: collationRequests.id })
    .from(collationRequests)
    .where(
      and(
        eq(collationRequests.ref, ref),
        eq(collationRequests.templateId, sourceTemplateId),
      ),
    );
  return request
    ? loadRequestSource(getDb(), request.id, sourceTemplateId)
    : null;
}

export type LaunchTemplate =
  | { kind: "existing"; templateId: string }
  | {
      kind: "new";
      name: string;
      fields: TemplateField[];
      /** 2.10 — the saved template this one was copied from, for "Pre-fill from"; not stored. */
      copiedFromTemplateId?: string | null;
    };

export type LaunchPrefill =
  | { kind: "excel"; fileName: string; rows: PrefillRow[] }
  | { kind: "request"; requestId: string };

/** The template a launch uses; a new one is saved in the launch's own transaction. */
async function resolveTemplate(
  tx: Tx,
  actor: Actor,
  choice: LaunchTemplate,
): Promise<
  { ok: true; template: typeof templates.$inferSelect } | ActionFailure
> {
  if (choice.kind === "existing") {
    const [template] = await tx
      .select()
      .from(templates)
      .where(eq(templates.id, choice.templateId));
    return template ? { ok: true, template } : failure("template_deleted");
  }
  if (await templateNameTaken(choice.name, undefined, tx))
    return failure("template_name_taken");
  const template = await createTemplateInTx(tx, actor, {
    name: choice.name,
    fields: choice.fields,
  });
  return { ok: true, template };
}

async function loadPrefillSource(
  tx: Tx,
  prefill: LaunchPrefill | null,
  template: { fields: TemplateField[] },
  /** The saved template whose earlier requests may pre-fill: the one launched, or the one copied. */
  sourceTemplateId: string | null,
): Promise<{ ok: true; source: PrefillSource | null } | ActionFailure> {
  if (!prefill) return { ok: true, source: null };
  if (prefill.kind === "excel")
    return loadExcelSource(prefill.fileName, prefill.rows, template.fields);
  const source = sourceTemplateId
    ? await loadCopySource(
        tx,
        prefill.requestId,
        sourceTemplateId,
        template.fields,
      )
    : null;
  return source ? { ok: true, source } : failure("prefill_source_unavailable");
}

// ─── Launch ───────────────────────────────────────────────────────────────────

/**
 * 2.1 — launch: saves a new template if the request brings one, freezes the template fields
 * (1.5) and creates one Draft worksheet per chosen member of the group.
 * Everything happens in one transaction, so a refused launch leaves no template behind. With a
 * pre-fill source, the chosen recipients must be exactly the source's officers (2.7, 2.10) and
 * each worksheet starts with that officer's values.
 */
export async function launchRequest(
  actor: Actor,
  input: {
    name: string;
    description: string | null;
    deadlineDate: string;
    groupId: string;
    memberIds: string[];
    /** 2.1 — the approval levels, checked by `approvalLevelsSchema`. */
    approvalLevels: ApprovalLevel[];
    template: LaunchTemplate;
    prefill: LaunchPrefill | null;
  },
): Promise<{ ok: true; ref: string } | ActionFailure> {
  try {
    return await getDb().transaction((tx) => launchInTx(tx, actor, input));
  } catch (error) {
    if (isAppError(error)) return error.failure;
    throw error;
  }
}

async function launchInTx(
  tx: Tx,
  actor: Actor,
  input: Parameters<typeof launchRequest>[1],
): Promise<{ ok: true; ref: string }> {
  const [group] = await tx
    .select({ id: groups.id, name: groups.name })
    .from(groups)
    .where(eq(groups.id, input.groupId));
  if (!group) return refuse(failure("group_deleted"));
  const resolved = await resolveAssignments(tx, group.id, input.memberIds);
  if (!resolved.ok) return refuse(resolved);
  const { assignments } = resolved;

  const resolvedTemplate = await resolveTemplate(tx, actor, input.template);
  if (!resolvedTemplate.ok) return refuse(resolvedTemplate);
  const { template } = resolvedTemplate;

  const loaded = await loadPrefillSource(
    tx,
    input.prefill,
    template,
    input.template.kind === "existing"
      ? template.id
      : (input.template.copiedFromTemplateId ?? null),
  );
  if (!loaded.ok) return refuse(loaded);
  const { source } = loaded;
  if (source) {
    const comparison = compareOfficers(
      source.officers,
      assignments.map((a) => a.name),
    );
    if (!comparison.exact)
      refuse(
        failure("prefill_rejected", {
          params: { source: source.name },
          fieldErrors: { "": mismatchProblems(source.name, comparison) },
        }),
      );
  }

  const ref = await uniqueRef(tx);
  const [request] = await tx
    .insert(collationRequests)
    .values({
      ref,
      name: input.name.trim(),
      description: input.description,
      templateId: template.id,
      templateName: template.name,
      templateVersion: template.version,
      fields: template.fields,
      approvalLevels: input.approvalLevels,
      groupId: group.id,
      deadlineDate: input.deadlineDate,
      deadlineAt: deadlineAtFromDate(input.deadlineDate),
      createdById: actor?.id ?? null,
    })
    .returning({ id: collationRequests.id });
  const created = await insertSubmissions(
    tx,
    request.id,
    assignments,
    (a) => source?.valuesFor(a.name) ?? {},
  );
  await recordAudit(tx, {
    actor,
    action: "request.launch",
    entityType: "request",
    entityId: request.id,
    summary: `Launched "${input.name}" (${ref}) to ${created} worksheet(s) of group "${group.name}", due ${input.deadlineDate}`,
    details: {
      templateId: template.id,
      templateVersion: template.version,
      groupId: group.id,
      approvalLevels: input.approvalLevels.map((l) => l.name),
      ...source?.audit,
    },
  });
  return { ok: true, ref };
}

async function uniqueRef(exec: Db | Tx): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const ref = generateRequestRef();
    const [hit] = await exec
      .select({ id: collationRequests.id })
      .from(collationRequests)
      .where(eq(collationRequests.ref, ref));
    if (!hit) return ref;
  }
  throw new Error("Could not allocate a request reference");
}

/**
 * 2.1 — more of the request's own group can be added after launch, before the deadline, as
 * Draft. An officer already in the request can't be added again.
 */
export async function addOfficers(
  actor: Actor,
  requestId: string,
  memberIds: string[],
): Promise<{ ok: true; added: number } | ActionFailure> {
  return getDb().transaction(async (tx) => {
    const [request] = await tx
      .select({
        id: collationRequests.id,
        name: collationRequests.name,
        groupId: collationRequests.groupId,
      })
      .from(collationRequests)
      .where(
        and(
          eq(collationRequests.id, requestId),
          gt(collationRequests.deadlineAt, new Date()),
        ),
      )
      .for("update");
    if (!request) return failure("officers_after_deadline");
    if (!request.groupId) return failure("request_group_deleted");
    const resolved = await resolveAssignments(tx, request.groupId, memberIds);
    if (!resolved.ok) return resolved;

    const present = new Set(
      (
        await tx
          .select({ personId: submissions.officerPersonId })
          .from(submissions)
          .where(eq(submissions.requestId, requestId))
      ).map((s) => s.personId),
    );
    const already = resolved.assignments
      .filter((a) => present.has(a.personId))
      .map((a) => a.name);
    if (already.length)
      return failure("already_in_request", { params: { names: already } });

    const added = await insertSubmissions(
      tx,
      requestId,
      resolved.assignments,
      () => ({}),
    );
    await recordAudit(tx, {
      actor,
      action: "request.add_officers",
      entityType: "request",
      entityId: requestId,
      summary: `Added ${added} worksheet(s) to "${request.name}"`,
    });
    return { ok: true, added };
  });
}
