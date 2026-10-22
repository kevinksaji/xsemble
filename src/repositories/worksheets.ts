import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";

import { collationRequests, submissions, uploadedFiles } from "@/db/schema";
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

/** 3.2 autosave. `expectedRevision` stops a stale tab from overwriting newer work. */
export async function saveWorksheetValues(
  id: string,
  personId: string,
  values: WorksheetValues,
  expectedRevision: number,
): Promise<{ ok: true; revision: number } | WriteFailure> {
  return getDb().transaction(async (tx) => {
    const locked = await lockOfficerWorksheet(tx, id, personId);
    if (!locked.ok) return locked;
    if (locked.row.revision !== expectedRevision)
      return { ok: false, reason: STALE_REASON, code: "stale" };
    const clean = pickFieldValues(values, locked.row.fields);
    if (!(await fileRefsBelongTo(tx, id, clean)))
      return {
        ok: false,
        reason: "A file in this worksheet was not uploaded here",
        code: "invalid",
      };
    const [updated] = await tx
      .update(submissions)
      .set({ values: clean, revision: sql`${submissions.revision} + 1` })
      .where(eq(submissions.id, id))
      .returning({ revision: submissions.revision });
    return { ok: true, revision: updated.revision };
  });
}

/**
 * 3.4 submit / 3.6 resubmit: required fields enforced, routed to the project's Approving Officer.
 */
export async function submitWorksheet(
  actor: Actor,
  id: string,
  personId: string,
  values: WorksheetValues,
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
    const clean = pickFieldValues(values, row.fields);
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
      summary: `${resubmitted ? "Resubmitted" : "Submitted"} "${row.requestName}" · ${row.project}`,
    });
    return { ok: true, status: t.next };
  });
}
