import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";

import {
  collationRequests,
  submissions,
  uploadedFiles,
  users,
} from "@/db/schema";
import { getDb, type Tx } from "@/lib/db";
import {
  OFFICER_EDITABLE,
  type SubmissionStatus,
  transition,
} from "@/lib/domain/status";
import {
  hasValues,
  isFileRef,
  pickFieldValues,
  validateValues,
  valuePath,
  type WorksheetValues,
} from "@/lib/domain/worksheet";
import { errorMessage } from "@/lib/errors/catalog";
import {
  type ActionFailure,
  failure,
  type FieldErrors,
} from "@/lib/errors/result";

import { type Actor, recordAudit } from "./audit";

/** Officer writes to their own worksheet (3.2, 3.4, 3.6). */

/**
 * What the officer edits: the values, plus the project the worksheet is for and the Approving
 * Officer it goes to (3.4), both theirs to choose.
 */
export type WorksheetDraft = {
  values: WorksheetValues;
  project: string | null;
  approverPersonId: string | null;
};

/** Locks the officer's own, still-editable, pre-deadline worksheet for update. */
async function lockOfficerWorksheet(tx: Tx, id: string, personId: string) {
  const [row] = await tx
    .select({
      id: submissions.id,
      status: submissions.status,
      revision: submissions.revision,
      fields: collationRequests.fields,
      deadlineAt: collationRequests.deadlineAt,
      requestName: collationRequests.name,
      project: submissions.project,
      approverPersonId: submissions.approverPersonId,
      firstSubmittedAt: submissions.firstSubmittedAt,
    })
    .from(submissions)
    .innerJoin(
      collationRequests,
      eq(collationRequests.id, submissions.requestId),
    )
    .where(
      and(eq(submissions.id, id), eq(submissions.officerPersonId, personId)),
    )
    .for("update", { of: submissions });
  if (!row) return failure("not_found");
  if (row.deadlineAt.getTime() <= Date.now())
    return failure("worksheet_deadline_passed");
  if (!OFFICER_EDITABLE.includes(row.status))
    return failure("worksheet_with_approver");
  return { ok: true as const, row };
}

/** File Upload values may only reference files uploaded to this same worksheet. */
async function fileRefsBelongTo(
  tx: Tx,
  submissionId: string,
  values: WorksheetValues,
): Promise<boolean> {
  const ids = new Set(
    Object.values(values).flatMap((v) => (isFileRef(v) ? [v.fileId] : [])),
  );
  if (ids.size === 0) return true;
  const found = await tx
    .select({ id: uploadedFiles.id })
    .from(uploadedFiles)
    .where(
      and(
        eq(uploadedFiles.submissionId, submissionId),
        inArray(uploadedFiles.id, [...ids]),
      ),
    );
  return found.length === ids.size;
}

/**
 * 3.4 — the project and Approving Officer as they may be saved: the project trimmed (blank is
 * none), and the approver an active account holder other than the officer. The approver is fixed
 * once the worksheet is first submitted, so a returned worksheet goes back to the same AO.
 */
async function checkDetails(
  tx: Tx,
  row: { approverPersonId: string | null; firstSubmittedAt: Date | null },
  officerPersonId: string,
  draft: WorksheetDraft,
): Promise<
  | { ok: true; project: string | null; approverPersonId: string | null }
  | ActionFailure
> {
  const project = draft.project?.trim() || null;
  const approverPersonId = draft.approverPersonId;
  if (approverPersonId === row.approverPersonId)
    return { ok: true, project, approverPersonId };
  if (row.firstSubmittedAt)
    return failure("approver_fixed", { field: "approverPersonId" });
  if (!approverPersonId) return { ok: true, project, approverPersonId };
  if (approverPersonId === officerPersonId)
    return failure("approver_is_self", { field: "approverPersonId" });
  const [account] = await tx
    .select({ id: users.id })
    .from(users)
    .where(
      and(eq(users.personId, approverPersonId), eq(users.status, "active")),
    );
  if (!account)
    return failure("approver_inactive", { field: "approverPersonId" });
  return { ok: true, project, approverPersonId };
}

/** 3.2 autosave. `expectedRevision` stops a stale tab from overwriting newer work. */
export async function saveWorksheetValues(
  id: string,
  personId: string,
  draft: WorksheetDraft,
  expectedRevision: number,
): Promise<{ ok: true; revision: number } | ActionFailure> {
  return getDb().transaction(async (tx) => {
    const locked = await lockOfficerWorksheet(tx, id, personId);
    if (!locked.ok) return locked;
    if (locked.row.revision !== expectedRevision)
      return failure("worksheet_stale");
    const details = await checkDetails(tx, locked.row, personId, draft);
    if (!details.ok) return details;
    const clean = pickFieldValues(draft.values, locked.row.fields);
    if (!(await fileRefsBelongTo(tx, id, clean)))
      return failure("file_not_from_worksheet");
    const [updated] = await tx
      .update(submissions)
      .set({
        values: clean,
        project: details.project,
        approverPersonId: details.approverPersonId,
        revision: sql`${submissions.revision} + 1`,
      })
      .where(eq(submissions.id, id))
      .returning({ revision: submissions.revision });
    return { ok: true, revision: updated.revision };
  });
}

/**
 * 3.4 submit / 3.6 resubmit: required fields, the project and an Approving Officer enforced, and
 * routed to the Approving Officer the officer chose.
 */
export async function submitWorksheet(
  actor: Actor,
  id: string,
  personId: string,
  draft: WorksheetDraft,
  expectedRevision: number,
): Promise<{ ok: true; status: SubmissionStatus } | ActionFailure> {
  return getDb().transaction(async (tx) => {
    const locked = await lockOfficerWorksheet(tx, id, personId);
    if (!locked.ok) return locked;
    const { row } = locked;
    if (row.revision !== expectedRevision) return failure("worksheet_stale");
    const details = await checkDetails(tx, row, personId, draft);
    if (!details.ok) return details;
    if (!details.project || !details.approverPersonId) {
      const missing: FieldErrors = {};
      if (!details.project)
        missing.project = [errorMessage("project_required")];
      if (!details.approverPersonId)
        missing.approverPersonId = [errorMessage("approver_required")];
      return failure("submission_details_missing", { fieldErrors: missing });
    }
    const clean = pickFieldValues(draft.values, row.fields);
    if (!hasValues(clean, row.fields)) return failure("worksheet_empty");
    const issues = validateValues(row.fields, clean, { requireFilled: true });
    if (issues.length) {
      const fieldErrors: FieldErrors = {};
      for (const issue of issues)
        (fieldErrors[valuePath(issue.fieldId)] ??= []).push(issue.message);
      return failure("worksheet_has_issues", {
        params: { count: issues.length },
        fieldErrors,
      });
    }
    const t = transition(row.status, "submit");
    if (!t.ok) return failure("status_changed");
    await tx
      .update(submissions)
      .set({
        values: clean,
        project: details.project,
        approverPersonId: details.approverPersonId,
        status: t.next,
        revision: sql`${submissions.revision} + 1`,
        statusChangedAt: sql`now()`,
        lastSubmittedAt: sql`now()`,
        firstSubmittedAt: sql`coalesce(${submissions.firstSubmittedAt}, now())`,
      })
      .where(eq(submissions.id, id));
    const resubmitted = t.next === "resubmitted";
    await recordAudit(tx, {
      actor,
      action: resubmitted ? "submission.resubmit" : "submission.submit",
      entityType: "submission",
      entityId: id,
      summary: `${resubmitted ? "Resubmitted" : "Submitted"} "${row.requestName}" · ${details.project}`,
    });
    return { ok: true, status: t.next };
  });
}
