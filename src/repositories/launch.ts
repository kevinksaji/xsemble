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
import { mapValuesToFields } from "@/lib/domain/copy-rows";
import { deadlineAtFromDate } from "@/lib/domain/deadline";
import type { TemplateField } from "@/lib/domain/fields";
import { checkPrefillRows, type PrefillRow } from "@/lib/domain/prefill-rows";
import {
  compareProjects,
  mismatchProblems,
  projectKey,
} from "@/lib/domain/project";
import { APPROVED } from "@/lib/domain/status";
import {
  hasValues,
  pickFieldValues,
  type WorksheetValues,
} from "@/lib/domain/worksheet";

import { type Actor, recordAudit } from "./audit";
import { listGroupMembers } from "./groups";
import { createTemplateInTx, templateNameTaken } from "./templates";

/**
 * Launching a request and adding officers to it (2.1, 2.7, 2.10, 2.1). A request goes to
 * one group; each recipient is a member of it, and each project has one officer and one approver.
 */

type Assignment = {
  personId: string;
  project: string;
  approverPersonId: string;
};

type Failure = { ok: false; reason: string };
const fail = (reason: string): Failure => ({ ok: false, reason });

/** Thrown inside a transaction to undo it (a returned failure would commit what came before). */
class Refusal extends Error {}
const refuse = (failure: Failure): never => {
  throw new Refusal(failure.reason);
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
): Promise<{ ok: true; assignments: Assignment[] } | Failure> {
  const ids = [...new Set(memberIds)];
  if (ids.length === 0) return fail("Select at least one recipient");
  const members = await listGroupMembers(exec, groupId, ids);
  if (members.length !== ids.length)
    return fail("Some selected recipients aren't in this group");
  return {
    ok: true,
    assignments: members.map((m) => ({
      personId: m.personId,
      project: m.project,
      approverPersonId: m.approverPersonId,
    })),
  };
}

/** Writes one Draft worksheet per assignment; the database refuses a project twice in a request. */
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
        project: a.project,
        department: departmentOf.get(a.personId) ?? null,
        approverPersonId: a.approverPersonId,
        status: "draft" as const,
        values: valuesFor(a),
      })),
    )
    .returning({ id: submissions.id });
  return inserted.length;
}

// ─── Pre-fill sources (2.7, 2.10) ─────────────────────────────────────────────

/**
 * Where a new request's starting values come from: Excel rows (2.7) or an earlier request
 * on the same template, or on the template this one was copied from (2.10). Either way the source names its projects, and the launch needs the
 * chosen recipients to be on exactly those projects.
 */
type PrefillSource = {
  /** What the messages call it: the file name or the earlier request's name. */
  name: string;
  /** Every project the source has. */
  projects: string[];
  valuesFor: (project: string) => WorksheetValues;
  /** Extra facts for the launch audit event. */
  audit: Record<string, unknown>;
};

/** 2.7 — Excel rows, one per project, checked against the template they are launched with. */
function loadExcelSource(
  fileName: string,
  rows: PrefillRow[],
  fields: TemplateField[],
): { ok: true; source: PrefillSource } | Failure {
  const problems = checkPrefillRows(fields, rows);
  if (problems.length > 0) return fail(`${fileName}: ${problems.join("; ")}`);
  const byProject = new Map(
    rows.map((r) => [projectKey(r.project), pickFieldValues(r.values, fields)]),
  );
  return {
    ok: true,
    source: {
      name: fileName,
      projects: rows.map((r) => r.project),
      valuesFor: (project) => ({ ...byProject.get(projectKey(project)) }),
      audit: { importedFrom: fileName, importedRows: rows.length },
    },
  };
}

/**
 * 2.10 — an earlier request on `sourceTemplateId`: every worksheet's project (they all count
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
      project: submissions.project,
      status: submissions.status,
      values: submissions.values,
    })
    .from(submissions)
    .where(eq(submissions.requestId, requestId))
    .orderBy(submissions.project);
  return {
    ...request,
    // Only an approved worksheet carries its values over; the others still count as a project.
    rows: worksheets.map((w): PrefillRow => ({
      project: w.project,
      values: APPROVED.includes(w.status) ? w.values : {},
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
    project: r.project,
    values: mapValuesToFields(r.values, source.fields, target),
  }));
  const byProject = new Map(rows.map((r) => [projectKey(r.project), r.values]));
  return {
    name: source.name,
    projects: rows.map((r) => r.project),
    valuesFor: (project) => ({ ...byProject.get(projectKey(project)) }),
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
      projects: sql<
        string[]
      >`coalesce(array_agg(${submissions.project} order by ${submissions.project}) filter (where ${submissions.id} is not null), '{}')`,
    })
    .from(collationRequests)
    .leftJoin(submissions, eq(submissions.requestId, collationRequests.id))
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
      basedOnTemplateId?: string | null;
    };

export type LaunchPrefill =
  | { kind: "excel"; fileName: string; rows: PrefillRow[] }
  | { kind: "request"; requestId: string };

/** The template a launch uses; a new one is saved in the launch's own transaction. */
async function resolveTemplate(
  tx: Tx,
  actor: Actor,
  choice: LaunchTemplate,
): Promise<{ ok: true; template: typeof templates.$inferSelect } | Failure> {
  if (choice.kind === "existing") {
    const [template] = await tx
      .select()
      .from(templates)
      .where(eq(templates.id, choice.templateId));
    return template
      ? { ok: true, template }
      : fail("The template no longer exists");
  }
  if (await templateNameTaken(choice.name, undefined, tx))
    return fail("A template with this name already exists");
  let basedOn: { id: string; name: string } | null = null;
  if (choice.basedOnTemplateId) {
    const [source] = await tx
      .select({ id: templates.id, name: templates.name })
      .from(templates)
      .where(eq(templates.id, choice.basedOnTemplateId));
    if (!source) return fail("The source template no longer exists");
    basedOn = source;
  }
  const template = await createTemplateInTx(tx, actor, {
    name: choice.name,
    fields: choice.fields,
    basedOn,
  });
  return { ok: true, template };
}

async function loadPrefillSource(
  tx: Tx,
  prefill: LaunchPrefill | null,
  template: { fields: TemplateField[] },
  /** The saved template whose earlier requests may pre-fill: the one launched, or the one copied. */
  sourceTemplateId: string | null,
): Promise<{ ok: true; source: PrefillSource | null } | Failure> {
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
  return source
    ? { ok: true, source }
    : fail("That request isn't available as a pre-fill for this template");
}

// ─── Launch ───────────────────────────────────────────────────────────────────

/**
 * 2.1 — launch: saves a new template if the request brings one, freezes the template fields
 * (1.5) and creates one Draft worksheet per chosen member of the group.
 * Everything happens in one transaction, so a refused launch leaves no template behind. With a pre-fill source, the chosen recipients must be
 * on exactly the source's projects (2.7, 2.10) and each worksheet starts with that project's values.
 */
export async function launchRequest(
  actor: Actor,
  input: {
    name: string;
    description: string | null;
    deadlineDate: string;
    groupId: string;
    memberIds: string[];
    template: LaunchTemplate;
    prefill: LaunchPrefill | null;
  },
): Promise<{ ok: true; ref: string } | Failure> {
  try {
    return await getDb().transaction((tx) => launchInTx(tx, actor, input));
  } catch (error) {
    if (error instanceof Refusal) return fail(error.message);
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
  if (!group) return refuse(fail("The group no longer exists"));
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
      : (input.template.basedOnTemplateId ?? null),
  );
  if (!loaded.ok) return refuse(loaded);
  const { source } = loaded;
  if (source) {
    const comparison = compareProjects(
      source.projects,
      assignments.map((a) => a.project),
    );
    if (!comparison.exact)
      refuse(fail(mismatchProblems(source.name, comparison).join(" ")));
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
    (a) => source?.valuesFor(a.project) ?? {},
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
 * Draft. A project already in the request can't be added again.
 */
export async function addOfficers(
  actor: Actor,
  requestId: string,
  memberIds: string[],
): Promise<{ ok: true; added: number } | Failure> {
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
    if (!request) return fail("Officers can only be added before the deadline");
    if (!request.groupId)
      return fail(
        "This request's group no longer exists, so no one can be added",
      );
    const resolved = await resolveAssignments(tx, request.groupId, memberIds);
    if (!resolved.ok) return resolved;

    const present = new Set(
      (
        await tx
          .select({ project: submissions.project })
          .from(submissions)
          .where(eq(submissions.requestId, requestId))
      ).map((s) => projectKey(s.project)),
    );
    const already = resolved.assignments
      .filter((a) => present.has(projectKey(a.project)))
      .map((a) => a.project);
    if (already.length)
      return fail(`Already in this request: ${already.join(", ")}`);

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
