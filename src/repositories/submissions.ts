import "server-only";

import { and, asc, eq, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  collationRequests,
  people,
  remarkReads,
  remarks,
  submissions,
} from "@/db/schema";
import { getDb } from "@/lib/db";
import type { SubmissionStatus } from "@/lib/domain/status";

const officer = alias(people, "officer");
const approver = alias(people, "approver");

// ─── Shared detail loader ─────────────────────────────────────────────────────

const detailColumns = {
  id: submissions.id,
  status: submissions.status,
  values: submissions.values,
  revision: submissions.revision,
  project: submissions.project,
  officerPersonId: submissions.officerPersonId,
  officerName: officer.name,
  approverPersonId: submissions.approverPersonId,
  approverName: approver.name,
  statusChangedAt: submissions.statusChangedAt,
  lastSubmittedAt: submissions.lastSubmittedAt,
  decidedAt: submissions.decidedAt,
  requestId: collationRequests.id,
  requestRef: collationRequests.ref,
  requestName: collationRequests.name,
  requestDescription: collationRequests.description,
  fields: collationRequests.fields,
  deadlineDate: collationRequests.deadlineDate,
  deadlineAt: collationRequests.deadlineAt,
};

export async function getSubmission(id: string) {
  const [row] = await getDb()
    .select(detailColumns)
    .from(submissions)
    .innerJoin(
      collationRequests,
      eq(collationRequests.id, submissions.requestId),
    )
    .innerJoin(officer, eq(officer.id, submissions.officerPersonId))
    // 3.4 — no approver until the officer picks one.
    .leftJoin(approver, eq(approver.id, submissions.approverPersonId))
    .where(eq(submissions.id, id));
  return row ?? null;
}

/** Who may see a submission: its officer, its AO, or any PMO. */
export function canView(
  sub: { officerPersonId: string; approverPersonId: string | null },
  user: { personId: string; isPmo: boolean },
): "officer" | "approver" | "pmo" | null {
  if (sub.officerPersonId === user.personId) return "officer";
  if (sub.approverPersonId === user.personId) return "approver";
  if (user.isPmo) return "pmo";
  return null;
}

/**
 * 3.3 — who is in a worksheet's remarks thread: its officer and its Approving Officer, privately.
 * The PMO can view the worksheet (`canView`) but is not in the thread.
 */
export function remarkParticipant(
  sub: { officerPersonId: string; approverPersonId: string | null },
  user: { personId: string; isPmo: boolean },
): "officer" | "approver" | null {
  const role = canView(sub, user);
  return role === "officer" || role === "approver" ? role : null;
}

// ─── Officer inbox (3.1) ──────────────────────────────────────────────────────

export type InboxItem = {
  id: string;
  requestName: string;
  requestRef: string;
  templateName: string;
  /** Set by the officer on their worksheet (3.4); null until then. */
  project: string | null;
  department: string | null;
  status: SubmissionStatus;
  deadlineDate: string;
  deadlineAt: Date;
  lastSubmittedAt: Date | null;
  approverName: string | null;
  officerName: string;
  unreadRemarks: number;
};

/** Visible remarks written by someone else after the viewer last read the thread. */
function unreadRemarksFor(userId: string) {
  return sql<number>`(
    select count(*)::int from ${remarks} r
    left join ${remarkReads} rr on rr.submission_id = r.submission_id and rr.user_id = ${userId}
    where r.submission_id = ${submissions.id}
      and r.deleted_at is null
      and r.author_user_id <> ${userId}
      and r.created_at <= ${submissions.statusChangedAt}
      and (rr.last_read_at is null or r.created_at > rr.last_read_at)
  )`;
}

const inboxColumns = (userId: string) => ({
  id: submissions.id,
  requestName: collationRequests.name,
  requestRef: collationRequests.ref,
  templateName: collationRequests.templateName,
  project: submissions.project,
  department: submissions.department,
  status: submissions.status,
  deadlineDate: collationRequests.deadlineDate,
  deadlineAt: collationRequests.deadlineAt,
  lastSubmittedAt: submissions.lastSubmittedAt,
  approverName: approver.name,
  officerName: officer.name,
  unreadRemarks: unreadRemarksFor(userId),
});

/** The inbox rows' query, before any filter: both lists share it. */
function selectInbox(userId: string) {
  return getDb()
    .select(inboxColumns(userId))
    .from(submissions)
    .innerJoin(
      collationRequests,
      eq(collationRequests.id, submissions.requestId),
    )
    .innerJoin(officer, eq(officer.id, submissions.officerPersonId))
    .leftJoin(approver, eq(approver.id, submissions.approverPersonId));
}

export async function listOfficerInbox(
  personId: string,
  userId: string,
): Promise<InboxItem[]> {
  return selectInbox(userId)
    .where(eq(submissions.officerPersonId, personId))
    .orderBy(asc(collationRequests.deadlineAt));
}

/** 4.1 — everything routed to this AO once submitted (drafts are the officer's business). */
export async function listApproverQueue(
  personId: string,
  userId: string,
): Promise<InboxItem[]> {
  return selectInbox(userId)
    .where(
      and(
        eq(submissions.approverPersonId, personId),
        sql`${submissions.firstSubmittedAt} is not null`,
      ),
    )
    .orderBy(asc(collationRequests.deadlineAt));
}

/** Badge counts for the nav (3.1 — in-app only notifications). */
export async function navCounts(personId: string) {
  const [row] = await getDb()
    .select({
      needsAttention: sql<number>`count(*) filter (where ${submissions.officerPersonId} = ${personId} and ${submissions.status} = 'returned' and ${collationRequests.deadlineAt} > now())::int`,
      awaitingReview: sql<number>`count(*) filter (where ${submissions.approverPersonId} = ${personId} and ${submissions.status} in ('submitted','resubmitted'))::int`,
      assigned: sql<number>`count(*) filter (where ${submissions.officerPersonId} = ${personId})::int`,
      reviewing: sql<number>`count(*) filter (where ${submissions.approverPersonId} = ${personId})::int`,
    })
    .from(submissions)
    .innerJoin(
      collationRequests,
      eq(collationRequests.id, submissions.requestId),
    )
    .where(
      or(
        eq(submissions.officerPersonId, personId),
        eq(submissions.approverPersonId, personId),
      ),
    );
  return (
    row ?? { needsAttention: 0, awaitingReview: 0, assigned: 0, reviewing: 0 }
  );
}
