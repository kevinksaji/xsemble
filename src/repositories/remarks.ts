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
 * worksheet changes hands): the officer's notes on submission (3.3), an approver's when they
 * decide (4.3). Authors always see their own. Only thread members call this (`threadMember`).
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
      // Written during the current turn. Compared in the database, where timestamps keep
      // microseconds (a JS Date keeps only milliseconds).
      inCurrentTurn: sql<boolean>`${remarks.createdAt} > ${submissions.turnStartedAt}`,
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
          sql`${remarks.createdAt} <= ${submissions.turnStartedAt}`,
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

export async function addRemark(
  submissionId: string,
  authorUserId: string,
  body: string,
): Promise<{ id: string }> {
  const [row] = await getDb()
    .insert(remarks)
    .values({ submissionId, authorUserId, body })
    .returning({ id: remarks.id });
  return row;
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
        ? { deletedAt: new Date() }
        : { body, editedAt: new Date() },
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
            and ${remarks.createdAt} > ${submissions.turnStartedAt}
            and ${collationRequests.deadlineAt} > now()
        )`,
      ),
    )
    .returning({ id: remarks.id });
  return result.length > 0;
}

export async function markRemarksRead(
  submissionId: string,
  userId: string,
): Promise<void> {
  await getDb()
    .insert(remarkReads)
    .values({ submissionId, userId, lastReadAt: new Date() })
    .onConflictDoUpdate({
      target: [remarkReads.submissionId, remarkReads.userId],
      set: { lastReadAt: new Date() },
    });
}
