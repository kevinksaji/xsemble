import "server-only";

import { z } from "zod";

import { getCurrentUser, requireUser } from "@/lib/auth/dal";
import {
  viewerOf,
  worksheetAccess,
  type WorksheetView as View,
} from "@/lib/domain/access";
import { daysFromToday, isPastDeadline } from "@/lib/domain/deadline";
import { levelSteps, reviewStateOf } from "@/lib/domain/review";
import { listRemarks } from "@/repositories/remarks";
import {
  getSubmission,
  type InboxItem,
  listApproverQueue,
  listOfficerInbox,
  navCounts,
  partiesOf,
} from "@/repositories/submissions";

/**
 * Each row with its time-based flags (computed once per request so server and client agree), its
 * review state, and the level the viewer approves at in its chain (null: not an approver of it).
 */
function inboxRows<Item extends InboxItem>(items: Item[], personId: string) {
  const now = new Date();
  return items.map((i) => ({
    ...i,
    review: reviewStateOf(i),
    myLevel: i.chain.find((c) => c.personId === personId)?.level ?? null,
    deadlinePassed: isPastDeadline(i.deadlineAt, now),
    daysLeft: daysFromToday(i.deadlineDate, now),
  }));
}

export type InboxRow = ReturnType<typeof inboxRows<InboxItem>>[number];

/** 3.1 */
export async function officerInboxQuery() {
  const user = await requireUser();
  return inboxRows(
    await listOfficerInbox(user.personId, user.id),
    user.personId,
  );
}

/** 4.1 — a review-queue row: an inbox row with its request's group, columns and (once submitted) values. */
export type QueueRow = Awaited<ReturnType<typeof reviewQueueQuery>>[number];

/** 4.1 */
export async function reviewQueueQuery() {
  const user = await requireUser();
  return inboxRows(
    await listApproverQueue(user.personId, user.id),
    user.personId,
  );
}

export async function navCountsQuery() {
  const user = await getCurrentUser();
  return user ? navCounts(user.personId) : null;
}

/**
 * One loader for every view of a worksheet: the officer's, an approver's review, or the PMO's
 * follow-up. `view` is the screen asking; whether it is the signed-in user's, and what they may
 * do there, comes from `access.ts`, never from the client.
 */
export async function worksheetQuery(id: string, view: View) {
  const user = await requireUser();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return null;
  const submission = await getSubmission(parsed.data);
  if (!submission) return null;
  const parties = partiesOf(submission);
  const viewer = viewerOf(parties, user, view);
  if (!viewer) return null;
  const access = worksheetAccess(parties, viewer);
  return {
    submission,
    viewer: { ...viewer, userId: user.id },
    access,
    review: parties.state,
    progress: levelSteps(
      parties.state,
      submission.approvalLevels,
      submission.chain,
    ),
    // 3.3 — the thread is the officer's and the approvers', never the PMO's.
    remarks: access.inThread
      ? await listRemarks(submission, {
          userId: user.id,
          canRemark: access.canRemark,
        })
      : [],
  };
}

export type WorksheetPage = NonNullable<
  Awaited<ReturnType<typeof worksheetQuery>>
>;

export type { RemarkView } from "@/repositories/remarks";
