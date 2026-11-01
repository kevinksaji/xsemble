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
  type ValueIssue,
  type WorksheetValues,
} from "@/lib/domain/worksheet";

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

type WriteFailure = {
  ok: false;
  reason: string;
  code?: "stale" | "locked" | "invalid";
};

const STALE_REASON =
  "This worksheet changed in another tab or window. Reload to continue.";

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
  if (!row)
    return {
      ok: false as const,
      reason: "Worksheet not found",
      code: "invalid" as const,
    };
  if (row.deadlineAt.getTime() <= Date.now())
    return {
      ok: false as const,
      reason: "The deadline has passed — this worksheet is locked",
      code: "locked" as const,
    };
  if (!OFFICER_EDITABLE.includes(row.status))
    return {
      ok: false as const,
      reason: "This worksheet is with your Approving Officer",
      code: "locked" as const,
    };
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
  | WriteFailure
> {
  const project = draft.project?.trim() || null;
  const approverPersonId = draft.approverPersonId;
  if (approverPersonId === row.approverPersonId)
    return { ok: true, project, approverPersonId };
  if (row.firstSubmittedAt)
    return {
      ok: false,
      reason:
        "Your Approving Officer can't change once the worksheet has been submitted",
      code: "invalid",
    };
  if (!approverPersonId) return { ok: true, project, approverPersonId };
  if (approverPersonId === officerPersonId)
    return {
      ok: false,
      reason: "You can't be your own Approving Officer",
      code: "invalid",
    };
  const [account] = await tx
    .select({ id: users.id })
    .from(users)
    .where(
      and(eq(users.personId, approverPersonId), eq(users.status, "active")),
    );
  if (!account)
    return {
      ok: false,
      reason: "Choose an Approving Officer who has an active account",
      code: "invalid",
    };
  return { ok: true, project, approverPersonId };
}

/** 3.2 autosave. `expectedRevision` stops a stale tab from overwriting newer work. */
export async function saveWorksheetValues(
  id: string,
  personId: string,
  draft: WorksheetDraft,
  expectedRevision: number,
): Promise<{ ok: true; revision: number } | WriteFailure> {
  return getDb().transaction(async (tx) => {
    const locked = await lockOfficerWorksheet(tx, id, personId);
    if (!locked.ok) return locked;
    if (locked.row.revision !== expectedRevision)
      return { ok: false, reason: STALE_REASON, code: "stale" };
    const details = await checkDetails(tx, locked.row, personId, draft);
    if (!details.ok) return details;
    const clean = pickFieldValues(draft.values, locked.row.fields);
    if (!(await fileRefsBelongTo(tx, id, clean)))
      return {
        ok: false,
        reason: "A file in this worksheet was not uploaded here",
        code: "invalid",
      };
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
): Promise<
  | { ok: true; status: SubmissionStatus }
  | (WriteFailure & { issues?: ValueIssue[] })
> {
  return getDb().transaction(async (tx) => {
    const locked = await lockOfficerWorksheet(tx, id, personId);
    if (!locked.ok) return locked;
    const { row } = locked;
    if (row.revision !== expectedRevision)
      return { ok: false, reason: STALE_REASON, code: "stale" };
    const details = await checkDetails(tx, row, personId, draft);
    if (!details.ok) return details;
    if (!details.project || !details.approverPersonId)
      return {
        ok: false,
        reason:
          "Enter your project and choose your Approving Officer before submitting",
        code: "invalid",
      };
    const clean = pickFieldValues(draft.values, row.fields);
    if (!hasValues(clean, row.fields))
      return {
        ok: false,
        reason: "Fill in the worksheet before submitting",
        code: "invalid",
      };
    const issues = validateValues(row.fields, clean, { requireFilled: true });
    if (issues.length)
      return {
        ok: false,
        reason: `Fix ${issues.length} issue(s) before submitting`,
        code: "invalid",
        issues,
      };
    const t = transition(row.status, "submit");
    if (!t.ok) return { ok: false, reason: t.reason, code: "invalid" };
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
