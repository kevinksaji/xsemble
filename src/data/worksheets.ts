import "server-only";

import { z } from "zod";

import { getCurrentUser, requireUser } from "@/lib/auth/dal";
import { daysFromToday, isPastDeadline } from "@/lib/domain/deadline";
import {
  AWAITING_REVIEW,
  OFFICER_EDITABLE,
  remarkTurn,
} from "@/lib/domain/status";
import { listRemarks } from "@/repositories/remarks";
import {
  canView,
  getSubmission,
  type InboxItem,
  listApproverQueue,
  listOfficerInbox,
  navCounts,
} from "@/repositories/submissions";

/** Time-based flags are computed once per request so server and client agree. */
function withDeadlineFlags(items: InboxItem[]) {
  const now = new Date();
  return items.map((i) => ({
    ...i,
    deadlinePassed: isPastDeadline(i.deadlineAt, now),
    daysLeft: daysFromToday(i.deadlineDate, now),
  }));
}

export type InboxRow = ReturnType<typeof withDeadlineFlags>[number];

/** 3.1 */
export async function officerInboxQuery() {
  const user = await requireUser();
  return withDeadlineFlags(await listOfficerInbox(user.personId, user.id));
}

/** 4.1 */
export async function reviewQueueQuery() {
  const user = await requireUser();
  return withDeadlineFlags(await listApproverQueue(user.personId, user.id));
}

export async function navCountsQuery() {
  const user = await getCurrentUser();
  return user ? navCounts(user.personId) : null;
}

/**
 * One loader for every view of a worksheet. `as` is the screen asking; access is checked
 * against the signed-in user, never trusted from the client.
 */
export async function worksheetQuery(
  id: string,
  as: "officer" | "approver" | "pmo",
) {
  const user = await requireUser();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return null;
  const sub = await getSubmission(parsed.data);
  if (!sub) return null;
  const role = canView(sub, user);
  // An officer who is also the PMO still sees their own worksheet as the officer.
  if (!role || (as !== "pmo" && role !== as) || (as === "pmo" && !user.isPmo))
    return null;
  const locked = isPastDeadline(sub.deadlineAt);
  const viewerRole = as;
  // 3.3 — remarks are a private thread between the officer and their AO: the PMO's view never
  // loads them, so their text never reaches a PMO screen.
  const remarks =
    viewerRole === "pmo"
      ? []
      : await listRemarks(sub.id, { userId: user.id, role: viewerRole });
  const officerCanEdit =
    as === "officer" && !locked && OFFICER_EDITABLE.includes(sub.status);
  return {
    submission: sub,
    remarks,
    viewer: { userId: user.id, role: viewerRole },
    locked,
    officerCanEdit,
    canDecide:
      as === "approver" && !locked && AWAITING_REVIEW.includes(sub.status),
    // Whoever's turn it is may remark, until the deadline. It is never the PMO's turn (3.3).
    canRemark: !locked && remarkTurn(sub.status) === as,
  };
}

export type WorksheetView = NonNullable<
  Awaited<ReturnType<typeof worksheetQuery>>
>;

export type { RemarkView } from "@/repositories/remarks";
