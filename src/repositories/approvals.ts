import "server-only";

import { and, eq, sql } from "drizzle-orm";

import { collationRequests, people, remarks, submissions } from "@/db/schema";
import { getDb } from "@/lib/db";
import { type SubmissionStatus, transition } from "@/lib/domain/status";

import { type Actor, recordAudit } from "./audit";

/** AO decisions (4.3, 4.4). */

type DecisionFailure = {
  ok: false;
  reason: string;
  code?: "locked" | "invalid";
};

export async function decideSubmission(
  actor: NonNullable<Actor>,
  id: string,
  approverPersonId: string,
  decision: "return" | "approve",
  remark: string | null,
): Promise<{ ok: true; status: SubmissionStatus } | DecisionFailure> {
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .select({
        status: submissions.status,
        deadlineAt: collationRequests.deadlineAt,
        requestName: collationRequests.name,
        project: submissions.project,
        officerName: people.name,
      })
      .from(submissions)
      .innerJoin(
        collationRequests,
        eq(collationRequests.id, submissions.requestId),
      )
      .innerJoin(people, eq(people.id, submissions.officerPersonId))
      .where(
        and(
          eq(submissions.id, id),
          eq(submissions.approverPersonId, approverPersonId),
        ),
      )
      .for("update", { of: submissions });
    if (!row) return { ok: false, reason: "Submission not found" };
    if (row.deadlineAt.getTime() <= Date.now())
      return {
        ok: false,
        reason: "The deadline has passed — this submission is auto-approved",
        code: "locked",
      };
    if (decision === "return" && !remark?.trim())
      return {
        ok: false,
        reason: "Add a remark explaining what needs to change",
        code: "invalid",
      };
    const t = transition(row.status, decision);
    if (!t.ok) return { ok: false, reason: t.reason, code: "invalid" };
    if (remark?.trim())
      await tx.insert(remarks).values({
        submissionId: id,
        authorUserId: actor.id,
        body: remark.trim(),
      });
    await tx
      .update(submissions)
      .set({
        status: t.next,
        statusChangedAt: sql`now()`,
        decidedAt: decision === "approve" ? sql`now()` : null,
        decidedById: decision === "approve" ? actor.id : null,
        revision: sql`${submissions.revision} + 1`,
      })
      .where(eq(submissions.id, id));
    await recordAudit(tx, {
      actor,
      action:
        decision === "approve" ? "submission.approve" : "submission.return",
      entityType: "submission",
      entityId: id,
      summary: `${decision === "approve" ? "Approved" : "Returned"} ${row.officerName}'s "${row.requestName}"${row.project ? ` · ${row.project}` : ""}`,
    });
    return { ok: true, status: t.next };
  });
}
