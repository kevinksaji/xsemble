import "server-only";

import { and, asc, eq, isNull, or, sql } from "drizzle-orm";

import {
  collationRequests,
  people,
  remarkReads,
  remarks,
  submissions,
  users,
} from "@/db/schema";
import { getDb } from "@/lib/db";
import { type ActionFailure, failure } from "@/lib/errors/result";

import type { SubmissionDetail } from "./submissions";

/** The remarks thread of a worksheet, between its officer and its approvers (3.3, 3.5, 4.3). */

/** Who wrote a remark: the officer, or the approver at a level (named, e.g. "DD"). */
type RemarkAuthor =
  | { kind: "officer" }
  | { kind: "approver"; levelName: string }
  | { kind: "other" };

export type RemarkView = {
  id: string;
  body: string;
  authorUserId: string;
  authorName: string;
  author: RemarkAuthor;
  createdAt: Date;
  editedAt: Date | null;
  canEdit: boolean;
};

/**
 * A remark is shared with the rest of the thread once the turn it was written in ends (the
 * worksheet changes hands, so `submissions.turn` goes up): the officer's notes on submission
 * (3.3), an approver's when they decide (4.3). Authors always see their own. Only thread members
 * call this (`threadMember`).
 */
export async function listRemarks(
  sub: SubmissionDetail,
  viewer: {
    userId: string;
    /** Whether the viewer may write now (their turn, before the deadline). */
    canRemark: boolean;
  },
): Promise<RemarkView[]> {
  const rows = await getDb()
    .select({
      id: remarks.id,
      body: remarks.body,
      authorUserId: remarks.authorUserId,
      authorName: people.name,
      authorPersonId: users.personId,
      createdAt: remarks.createdAt,
      editedAt: remarks.editedAt,
      inCurrentTurn: sql<boolean>`${remarks.turn} = ${submissions.turn}`,
    })
    .from(remarks)
    .innerJoin(submissions, eq(submissions.id, remarks.submissionId))
    .innerJoin(users, eq(users.id, remarks.authorUserId))
    .innerJoin(people, eq(people.id, users.personId))
    .where(
      and(
        eq(remarks.submissionId, sub.id),
        isNull(remarks.deletedAt),
        or(
          eq(remarks.authorUserId, viewer.userId),
          sql`${remarks.turn} < ${submissions.turn}`,
        ),
      ),
    )
    .orderBy(asc(remarks.createdAt));
  const authorOf = (personId: string): RemarkAuthor => {
    if (personId === sub.officerPersonId) return { kind: "officer" };
    const link = sub.chain.find((c) => c.personId === personId);
    const level = link && sub.approvalLevels[link.level];
    return level
      ? { kind: "approver", levelName: level.name }
      : { kind: "other" };
  };
  return rows.map(({ authorPersonId, inCurrentTurn, ...r }) => ({
    ...r,
    author: authorOf(authorPersonId),
    // 3.3 — editable by its author until the turn it was written in ends.
    canEdit:
      viewer.canRemark && r.authorUserId === viewer.userId && inCurrentTurn,
  }));
}

/**
 * Adds a remark in the turn the caller checked (`turn`, read with the permission check). The
 * worksheet row is locked, so if it changed hands in the meantime the remark is refused rather
 * than landing in a turn its author does not hold.
 */
export async function addRemark(
  submissionId: string,
  authorUserId: string,
  body: string,
  turn: number,
): Promise<{ ok: true; id: string } | ActionFailure> {
  return getDb().transaction(async (tx) => {
    const [current] = await tx
      .select({ turn: submissions.turn })
      .from(submissions)
      .where(eq(submissions.id, submissionId))
      .for("update");
    if (!current) return failure("not_found");
    if (current.turn !== turn) return failure("status_changed");
    const [row] = await tx
      .insert(remarks)
      .values({ submissionId, authorUserId, body, turn })
      .returning({ id: remarks.id });
    return { ok: true as const, id: row.id };
  });
}

/**
 * 3.3 — the author edits (or, with `body: null`, deletes) their remark while the turn it was
 * written in lasts, before the deadline. Returns false when it is not theirs, or no longer
 * editable.
 */
export async function editRemark(
  remarkId: string,
  authorUserId: string,
  body: string | null,
): Promise<boolean> {
  const result = await getDb()
    .update(remarks)
    .set(
      body === null
        ? { deletedAt: sql`now()` }
        : { body, editedAt: sql`now()` },
    )
    .where(
      and(
        eq(remarks.id, remarkId),
        eq(remarks.authorUserId, authorUserId),
        isNull(remarks.deletedAt),
        sql`exists (
          select 1 from ${submissions}
          join ${collationRequests} on ${collationRequests.id} = ${submissions.requestId}
          where ${submissions.id} = ${remarks.submissionId}
            and ${remarks.turn} = ${submissions.turn}
            and ${collationRequests.deadlineAt} > now()
        )`,
      ),
    )
    .returning({ id: remarks.id });
  return result.length > 0;
}

/** 3.5 — everything shared so far is read: remember the worksheet's current turn. */
export async function markRemarksRead(
  submissionId: string,
  userId: string,
): Promise<void> {
  const readTurn = sql`(select ${submissions.turn} from ${submissions} where ${submissions.id} = ${submissionId})`;
  await getDb()
    .insert(remarkReads)
    .values({ submissionId, userId, readTurn })
    .onConflictDoUpdate({
      target: [remarkReads.submissionId, remarkReads.userId],
      set: { readTurn },
    });
}
