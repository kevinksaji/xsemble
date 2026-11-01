import "server-only";

import { and, eq, isNull, lte, sql } from "drizzle-orm";

import { collationRequests, people, submissions } from "@/db/schema";
import { getDb } from "@/lib/db";
import { deadlineOutcome } from "@/lib/domain/status";
import { hasValues } from "@/lib/domain/worksheet";

import { recordAudit } from "./audit";

export type SweepResult = {
  requests: number;
  autoApproved: number;
  notSubmitted: number;
};

/**
 * 5.1 + 5.1 — for every request past its deadline that hasn't been closed:
 * Submitted/Resubmitted → Auto-approved; Draft/Returned with any values → Auto-approved as filled
 * (blank cells kept); empty Drafts → Not submitted. Decided worksheets are untouched.
 *
 * Idempotent and safe to run from several replicas at once: each request is claimed with
 * `FOR UPDATE SKIP LOCKED` and closed in the same transaction.
 */
export async function processDueDeadlines(
  now: Date = new Date(),
): Promise<SweepResult> {
  const result: SweepResult = { requests: 0, autoApproved: 0, notSubmitted: 0 };
  for (;;) {
    const processed = await getDb().transaction(async (tx) => {
      const [request] = await tx
        .select({
          id: collationRequests.id,
          name: collationRequests.name,
          fields: collationRequests.fields,
        })
        .from(collationRequests)
        .where(
          and(
            lte(collationRequests.deadlineAt, now),
            isNull(collationRequests.closedAt),
          ),
        )
        .orderBy(collationRequests.deadlineAt)
        .limit(1)
        .for("update", { skipLocked: true });
      if (!request) return false;

      const subs = await tx
        .select({
          id: submissions.id,
          status: submissions.status,
          values: submissions.values,
          project: submissions.project,
          officerName: people.name,
        })
        .from(submissions)
        .innerJoin(people, eq(people.id, submissions.officerPersonId))
        .where(eq(submissions.requestId, request.id))
        .for("update", { of: submissions });

      for (const sub of subs) {
        const filled = hasValues(sub.values, request.fields);
        const next = deadlineOutcome(sub.status, filled);
        if (next === sub.status) continue;
        await tx
          .update(submissions)
          .set({
            status: next,
            statusChangedAt: sql`now()`,
            decidedAt: next === "auto_approved" ? sql`now()` : null,
            decidedById: null,
            revision: sql`${submissions.revision} + 1`,
          })
          .where(eq(submissions.id, sub.id));
        if (next === "auto_approved") result.autoApproved++;
        else result.notSubmitted++;
        await recordAudit(tx, {
          actor: null,
          action:
            next === "auto_approved"
              ? "submission.auto_approve"
              : "submission.not_submitted",
          entityType: "submission",
          entityId: sub.id,
          summary: `${next === "auto_approved" ? "Auto-approved" : "Marked not submitted"} ${sub.officerName}'s "${request.name}"${sub.project ? ` · ${sub.project}` : ""} at the deadline`,
          details: { from: sub.status, hasValues: filled },
        });
      }
      await tx
        .update(collationRequests)
        .set({ closedAt: sql`now()` })
        .where(eq(collationRequests.id, request.id));
      result.requests++;
      return true;
    });
    if (!processed) return result;
  }
}
