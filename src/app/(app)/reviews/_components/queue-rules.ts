import type { InboxRow } from "@/data/worksheets";

/** 4.1 — at the viewer's level now, before the deadline: theirs to decide. */
export function isAwaitingMe(i: InboxRow): boolean {
  return (
    i.status === "in_review" &&
    i.myLevel !== null &&
    i.review.currentLevel === i.myLevel &&
    !i.deadlinePassed
  );
}

/** 4.4 — the viewer has approved it at their level (it may have moved on since). */
export function isApprovedByMe(i: InboxRow): boolean {
  return i.chain.some((c) => c.level === i.myLevel && c.approvedAt !== null);
}
