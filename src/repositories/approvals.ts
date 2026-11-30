import "server-only";

import { and, eq, sql } from "drizzle-orm";

import {
  collationRequests,
  people,
  remarks,
  submissionApprovers,
  submissions,
} from "@/db/schema";
import { getDb } from "@/lib/db";
import { type AccessUser, viewerOf } from "@/lib/domain/access";
import {
  approve,
  returnAt,
  type SubmissionStatus,
  turnHolder,
} from "@/lib/domain/review";
import { type ActionFailure, failure } from "@/lib/errors/result";

import { type Actor, recordAudit } from "./audit";
import { loadChains, partiesOf } from "./submissions";

/** Approvers' decisions, level by level (4.3, 4.4). */

type Decision = {
  status: SubmissionStatus;
  /** The level deciding next, when it moved on to one. */
  nextLevel: string | null;
};

/**
 * 4.3 / 4.4 — the approver at the deciding level approves (on to the next level, or approved
 * after the last) or returns it to the officer with a reason, posted to the remarks thread.
 * Approvals of earlier levels stay: resubmitting resumes at the level that returned it.
 */
export async function decideSubmission(
  actor: NonNullable<Actor>,
  id: string,
  user: AccessUser,
  decision: "return" | "approve",
  remark: string | null,
): Promise<({ ok: true } & Decision) | ActionFailure> {
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .select({
        status: submissions.status,
        currentLevel: submissions.currentLevel,
        reviewRound: submissions.reviewRound,
        officerPersonId: submissions.officerPersonId,
        project: submissions.project,
        officerName: people.name,
        requestName: collationRequests.name,
        approvalLevels: collationRequests.approvalLevels,
        deadlineAt: collationRequests.deadlineAt,
      })
      .from(submissions)
      .innerJoin(
        collationRequests,
        eq(collationRequests.id, submissions.requestId),
      )
      .innerJoin(people, eq(people.id, submissions.officerPersonId))
      .where(eq(submissions.id, id))
      .for("update", { of: submissions });
    if (!row) return failure("not_found");
    const chain = (await loadChains(tx, [id])).get(id) ?? [];
    const parties = partiesOf({ ...row, chain });
    const viewer = viewerOf(parties, user, "approver");
    if (viewer?.kind !== "approver") return failure("not_found");
    if (parties.deadlinePassed) return failure("submission_auto_approved");
    const holder = turnHolder(parties.state);
    if (holder?.kind !== "approver") return failure("status_changed");
    if (!viewer.levels.includes(holder.level)) return failure("not_your_turn");
    const reason = remark?.trim() ?? "";
    if (decision === "return" && !reason)
      return failure("return_needs_remark", { field: "remark" });

    const levels = row.approvalLevels;
    const t =
      decision === "approve"
        ? approve(parties.state, holder.level, levels.length)
        : returnAt(parties.state, holder.level);
    if (!t.ok) return failure("status_changed");
    const { next } = t;
    const final = next.status === "approved";

    if (decision === "approve")
      await tx
        .update(submissionApprovers)
        .set({ approvedAt: sql`now()`, approvedById: actor.id })
        .where(
          and(
            eq(submissionApprovers.submissionId, id),
            eq(submissionApprovers.level, holder.level),
          ),
        );
    else
      // Written in the same transaction as the turn changes, so it is shared with the officer.
      await tx
        .insert(remarks)
        .values({ submissionId: id, authorUserId: actor.id, body: reason });
    await tx
      .update(submissions)
      .set({
        status: next.status,
        currentLevel: next.currentLevel,
        turnStartedAt: sql`now()`,
        revision: sql`${submissions.revision} + 1`,
        ...(final && { decidedAt: sql`now()`, decidedById: actor.id }),
      })
      .where(eq(submissions.id, id));

    const level = levels[holder.level].name;
    const position = `${level} (${holder.level + 1} of ${levels.length})`;
    await recordAudit(tx, {
      actor,
      action:
        decision === "approve" ? "submission.approve" : "submission.return",
      entityType: "submission",
      entityId: id,
      summary: `${decision === "approve" ? (final ? "Approved (final)" : "Approved") : "Returned"} ${row.officerName}'s "${row.requestName}"${row.project ? ` · ${row.project}` : ""} as ${position}`,
      details: { level: holder.level, final },
    });
    return {
      ok: true,
      status: next.status,
      nextLevel:
        next.status === "in_review" && next.currentLevel !== null
          ? levels[next.currentLevel].name
          : null,
    };
  });
}
