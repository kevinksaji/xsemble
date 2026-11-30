import "server-only";

import { and, asc, eq, isNull, or, sql } from "drizzle-orm";

import { people, remarkReads, remarks, submissions, users } from "@/db/schema";
import { getDb } from "@/lib/db";
import { remarkTurn } from "@/lib/domain/status";

import { getSubmission } from "./submissions";

/** Remarks (3.3, 3.5, 4.3). */

export type RemarkView = {
  id: string;
  body: string;
  authorUserId: string;
  authorName: string;
  authorRole: "officer" | "approver" | "other";
  createdAt: Date;
  editedAt: Date | null;
  canEdit: boolean;
};

/**
 * A remark becomes visible to the other party once the turn it was written in ends
 * (the next status change): officer notes appear for the AO on submission (3.3), AO
 * remarks appear for the officer on return (4.3). Authors always see their own.
 *
 * 3.3 — the thread is private to the officer and their AO, so only they can be the viewer; the
 * PMO is not a role here.
 */
export async function listRemarks(
  submissionId: string,
  viewer: { userId: string; role: "officer" | "approver" },
): Promise<RemarkView[]> {
  const sub = await getSubmission(submissionId);
  if (!sub) return [];
  const rows = await getDb()
    .select({
      id: remarks.id,
      body: remarks.body,
      authorUserId: remarks.authorUserId,
      authorName: people.name,
      authorPersonId: users.personId,
      createdAt: remarks.createdAt,
      editedAt: remarks.editedAt,
      // Written during the current turn: after the last status change. Compared in the database,
      // where timestamps keep microseconds (a JS Date keeps only milliseconds).
      inCurrentTurn: sql<boolean>`${remarks.createdAt} > ${submissions.statusChangedAt}`,
    })
    .from(remarks)
    .innerJoin(submissions, eq(submissions.id, remarks.submissionId))
    .innerJoin(users, eq(users.id, remarks.authorUserId))
    .innerJoin(people, eq(people.id, users.personId))
    .where(
      and(
        eq(remarks.submissionId, submissionId),
        isNull(remarks.deletedAt),
        // The other party's remarks appear once the turn they were written in has ended.
        or(
          eq(remarks.authorUserId, viewer.userId),
          sql`${remarks.createdAt} <= ${submissions.statusChangedAt}`,
        ),
      ),
    )
    .orderBy(asc(remarks.createdAt));
  const turn = remarkTurn(sub.status);
  const open = sub.deadlineAt.getTime() > Date.now();
  return rows.map((r) => {
    const authorRole =
      r.authorPersonId === sub.officerPersonId
        ? "officer"
        : r.authorPersonId === sub.approverPersonId
          ? "approver"
          : "other";
    return {
      id: r.id,
      body: r.body,
      authorUserId: r.authorUserId,
      authorName: r.authorName,
      authorRole,
      createdAt: r.createdAt,
      editedAt: r.editedAt,
      // 3.3 — editable by its author until the turn ends (e.g. before submission).
      canEdit:
        open &&
        r.authorUserId === viewer.userId &&
        turn === viewer.role &&
        r.inCurrentTurn,
    };
  });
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

export async function editRemark(
  remarkId: string,
  authorUserId: string,
  body: string | null,
): Promise<boolean> {
  const db = getDb();
  const [row] = await db
    .select({
      submissionId: remarks.submissionId,
      createdAt: remarks.createdAt,
    })
    .from(remarks)
    .where(
      and(
        eq(remarks.id, remarkId),
        eq(remarks.authorUserId, authorUserId),
        isNull(remarks.deletedAt),
      ),
    );
  if (!row) return false;
  const result = await db
    .update(remarks)
    .set(
      body === null
        ? { deletedAt: new Date() }
        : { body, editedAt: new Date() },
    )
    .where(
      and(
        eq(remarks.id, remarkId),
        sql`${remarks.createdAt} > (select status_changed_at from ${submissions} where id = ${row.submissionId})`,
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
