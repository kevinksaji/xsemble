import "server-only";

import { and, asc, eq, exists, gt, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  collationRequests,
  people,
  remarkReads,
  remarks,
  submissionApprovers,
  submissions,
  users,
} from "@/db/schema";
import { type Db, getDb, type Tx } from "@/lib/db";
import type { WorksheetParties } from "@/lib/domain/access";
import type { ApprovalLevel } from "@/lib/domain/approval-levels";
import { isPastDeadline } from "@/lib/domain/deadline";
import {
  type ChainLink,
  reviewStateOf,
  type SubmissionStatus,
} from "@/lib/domain/review";

/** Reads of worksheets: one worksheet with its chain, the inbox and review queue, nav counts. */

const officer = alias(people, "officer");
const editor = alias(people, "editor");
const editorUser = alias(users, "editor_user");

// ─── Approval chains (3.4) ────────────────────────────────────────────────────

/** The approval chains of these worksheets, each in level order. */
export async function loadChains(
  exec: Db | Tx,
  submissionIds: readonly string[],
): Promise<Map<string, ChainLink[]>> {
  const chains = new Map<string, ChainLink[]>();
  if (submissionIds.length === 0) return chains;
  const links = await exec
    .select({
      submissionId: submissionApprovers.submissionId,
      level: submissionApprovers.level,
      personId: submissionApprovers.personId,
      name: people.name,
      approvedAt: submissionApprovers.approvedAt,
    })
    .from(submissionApprovers)
    .innerJoin(people, eq(people.id, submissionApprovers.personId))
    .where(inArray(submissionApprovers.submissionId, [...submissionIds]))
    .orderBy(asc(submissionApprovers.level));
  for (const { submissionId, ...link } of links)
    chains.set(submissionId, [...(chains.get(submissionId) ?? []), link]);
  return chains;
}

/** Adds each row's approval chain. */
async function withChains<T extends { id: string }>(
  exec: Db | Tx,
  rows: T[],
): Promise<(T & { chain: ChainLink[] })[]> {
  const chains = await loadChains(
    exec,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({ ...r, chain: chains.get(r.id) ?? [] }));
}

/** What decides who may see and do what on a worksheet (`access.ts`). */
export function partiesOf(row: {
  officerPersonId: string;
  chain: readonly ChainLink[];
  status: SubmissionStatus;
  currentLevel: number | null;
  reviewRound: number;
  deadlineAt: Date;
}): WorksheetParties {
  return {
    officerPersonId: row.officerPersonId,
    chain: row.chain,
    state: reviewStateOf(row),
    deadlinePassed: isPastDeadline(row.deadlineAt),
  };
}

// ─── One worksheet ────────────────────────────────────────────────────────────

/**
 * When the worksheet was finally approved, worked out rather than stored: the last level's
 * approval for Approved, the deadline sweep (which closes the request in the same transaction)
 * for Auto-approved, otherwise null.
 */
const decidedAt = sql<Date | null>`case
    when ${submissions.status} = 'approved' then (
      select max(${submissionApprovers.approvedAt}) from ${submissionApprovers}
      where ${submissionApprovers.submissionId} = ${submissions.id})
    when ${submissions.status} = 'auto_approved' then ${collationRequests.closedAt}
  end`.mapWith(collationRequests.closedAt);

const detailColumns = {
  id: submissions.id,
  status: submissions.status,
  currentLevel: submissions.currentLevel,
  reviewRound: submissions.reviewRound,
  values: submissions.values,
  revision: submissions.revision,
  project: submissions.project,
  officerPersonId: submissions.officerPersonId,
  officerName: officer.name,
  turn: submissions.turn,
  lastSubmittedAt: submissions.lastSubmittedAt,
  decidedAt,
  valuesEditedAt: submissions.valuesEditedAt,
  valuesEditedByName: editor.name,
  requestId: collationRequests.id,
  requestRef: collationRequests.ref,
  requestName: collationRequests.name,
  requestDescription: collationRequests.description,
  fields: collationRequests.fields,
  approvalLevels: collationRequests.approvalLevels,
  deadlineDate: collationRequests.deadlineDate,
  deadlineAt: collationRequests.deadlineAt,
};

/** A worksheet with its request's details and its approval chain. */
export async function getSubmission(id: string) {
  const [row] = await getDb()
    .select(detailColumns)
    .from(submissions)
    .innerJoin(
      collationRequests,
      eq(collationRequests.id, submissions.requestId),
    )
    .innerJoin(officer, eq(officer.id, submissions.officerPersonId))
    .leftJoin(editorUser, eq(editorUser.id, submissions.valuesEditedById))
    .leftJoin(editor, eq(editor.id, editorUser.personId))
    .where(eq(submissions.id, id));
  if (!row) return null;
  const [detail] = await withChains(getDb(), [row]);
  return detail;
}

export type SubmissionDetail = NonNullable<
  Awaited<ReturnType<typeof getSubmission>>
>;

// ─── Officer inbox (3.1) and review queue (4.1) ──────────────────────────────

export type InboxItem = {
  id: string;
  requestName: string;
  requestRef: string;
  templateName: string;
  /** Set by the officer on their worksheet (3.4); null until then. */
  project: string | null;
  department: string | null;
  status: SubmissionStatus;
  currentLevel: number | null;
  reviewRound: number;
  approvalLevels: ApprovalLevel[];
  deadlineDate: string;
  deadlineAt: Date;
  lastSubmittedAt: Date | null;
  officerName: string;
  unreadRemarks: number;
  chain: ChainLink[];
};

/** Remarks by someone else shared since the viewer last read the thread (3.5). */
function unreadRemarksFor(userId: string) {
  return sql<number>`(
    select count(*)::int from ${remarks} r
    left join ${remarkReads} rr on rr.submission_id = r.submission_id and rr.user_id = ${userId}
    where r.submission_id = ${submissions.id}
      and r.deleted_at is null
      and r.author_user_id <> ${userId}
      and r.turn < ${submissions.turn}
      and (rr.read_turn is null or r.turn >= rr.read_turn)
  )`;
}

/** The inbox rows' query, before any filter: both lists share it. */
function selectInbox(userId: string) {
  return getDb()
    .select({
      id: submissions.id,
      requestName: collationRequests.name,
      requestRef: collationRequests.ref,
      templateName: collationRequests.templateName,
      project: submissions.project,
      department: submissions.department,
      status: submissions.status,
      currentLevel: submissions.currentLevel,
      reviewRound: submissions.reviewRound,
      approvalLevels: collationRequests.approvalLevels,
      deadlineDate: collationRequests.deadlineDate,
      deadlineAt: collationRequests.deadlineAt,
      lastSubmittedAt: submissions.lastSubmittedAt,
      officerName: officer.name,
      unreadRemarks: unreadRemarksFor(userId),
    })
    .from(submissions)
    .innerJoin(
      collationRequests,
      eq(collationRequests.id, submissions.requestId),
    )
    .innerJoin(officer, eq(officer.id, submissions.officerPersonId));
}

/** 3.1 — the officer's own worksheets, earliest deadline first. */
export async function listOfficerInbox(
  personId: string,
  userId: string,
): Promise<InboxItem[]> {
  const rows = await selectInbox(userId)
    .where(eq(submissions.officerPersonId, personId))
    .orderBy(asc(collationRequests.deadlineAt));
  return withChains(getDb(), rows);
}

/**
 * 4.1 — every submitted worksheet with this person in its approval chain (drafts are the
 * officer's business), by template, then deadline.
 */
export async function listApproverQueue(
  personId: string,
  userId: string,
): Promise<InboxItem[]> {
  const rows = await selectInbox(userId)
    .where(
      and(
        gt(submissions.reviewRound, 0),
        exists(
          getDb()
            .select({ level: submissionApprovers.level })
            .from(submissionApprovers)
            .where(
              and(
                eq(submissionApprovers.submissionId, submissions.id),
                eq(submissionApprovers.personId, personId),
              ),
            ),
        ),
      ),
    )
    .orderBy(
      asc(collationRequests.templateName),
      asc(collationRequests.deadlineAt),
    );
  return withChains(getDb(), rows);
}

/** Badge counts for the nav (3.1 — in-app only notifications). */
export async function navCounts(personId: string) {
  const mine = alias(submissionApprovers, "mine");
  const [row] = await getDb()
    .select({
      needsAttention: sql<number>`count(*) filter (where ${submissions.officerPersonId} = ${personId} and ${submissions.status} = 'returned' and ${collationRequests.deadlineAt} > now())::int`,
      assigned: sql<number>`count(*) filter (where ${submissions.officerPersonId} = ${personId})::int`,
      reviewing: sql<number>`count(*) filter (where ${mine.submissionId} is not null and ${submissions.reviewRound} > 0)::int`,
      awaitingReview: sql<number>`count(*) filter (where ${submissions.status} = 'in_review' and ${mine.level} = ${submissions.currentLevel} and ${collationRequests.deadlineAt} > now())::int`,
    })
    .from(submissions)
    .innerJoin(
      collationRequests,
      eq(collationRequests.id, submissions.requestId),
    )
    // Nobody is at two levels of one chain (submission_approvers_person_uq), so this adds at most
    // one row per worksheet.
    .leftJoin(
      mine,
      and(eq(mine.submissionId, submissions.id), eq(mine.personId, personId)),
    )
    .where(
      sql`${submissions.officerPersonId} = ${personId} or ${mine.submissionId} is not null`,
    );
  return (
    row ?? { needsAttention: 0, assigned: 0, reviewing: 0, awaitingReview: 0 }
  );
}
