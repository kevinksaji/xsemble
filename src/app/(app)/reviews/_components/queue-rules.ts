import type { InboxRow } from "@/data/worksheets";
import type { StatusTone } from "@/lib/domain/review";

/** 4.1 — at the viewer's level now, before the deadline: theirs to decide. */
export function isAwaitingMe(i: InboxRow): boolean {
  return (
    i.status === "in_review" &&
    i.myLevel !== null &&
    i.review.currentLevel === i.myLevel &&
    !i.deadlinePassed
  );
}

/** 4.1 — in review at another level of the chain. */
export function isWithOtherLevels(i: InboxRow): boolean {
  return i.status === "in_review" && !isAwaitingMe(i);
}

/** 4.1 — the officer's to act on: not submitted yet, or returned to them. */
export function isWithOfficer(i: InboxRow): boolean {
  return i.status === "draft" || i.status === "returned";
}

/**
 * 4.1 — a past request: its deadline has passed, so every worksheet in it is decided (5.1) and
 * none needs the approver. The rest are active.
 */
export function isPastRequest(i: InboxRow): boolean {
  return i.deadlinePassed;
}

/** 4.1 — rows grouped by their collation request: by ref, since names can repeat. */
export function requestGroup(i: InboxRow): { key: string; label: string } {
  return { key: i.requestRef, label: i.requestName };
}

/** 4.1 — "5 worksheets, 2 awaiting you": a request's rows at a glance. */
export function groupSummary(rows: readonly InboxRow[]): string {
  const total = `${rows.length} ${rows.length === 1 ? "worksheet" : "worksheets"}`;
  const awaiting = rows.filter(isAwaitingMe).length;
  return awaiting > 0 ? `${total}, ${awaiting} awaiting you` : total;
}

/**
 * 4.1 — where a worksheet is, said from the approver's side: theirs to decide, with which level,
 * with the officer, or how it ended. The level's approver and progress are in the Approval column.
 */
export function queueStatus(i: InboxRow): { label: string; tone: StatusTone } {
  if (isAwaitingMe(i)) return { label: "Awaiting you", tone: "info" };
  switch (i.status) {
    case "in_review": {
      const level = i.approvalLevels[i.review.currentLevel ?? 0]?.name;
      return { label: level ? `With ${level}` : "In review", tone: "neutral" };
    }
    case "draft":
    case "returned":
      return { label: "With officer", tone: "warning" };
    case "approved":
      return { label: "Approved", tone: "success" };
    case "auto_approved":
      return { label: "Auto-approved", tone: "success" };
    case "not_submitted":
      return { label: "Not submitted", tone: "danger" };
  }
}

/**
 * 4.5 — the line under the approval bar: how far along and who has it ("2 of 3, Deputy Director
 * Faisal"), why it is with the officer, or how many levels approved.
 */
export function approvalDetail(i: InboxRow): string {
  const total = i.approvalLevels.length;
  const level = i.review.currentLevel;
  switch (i.status) {
    case "in_review": {
      const at = level ?? 0;
      const approver = i.chain.find((c) => c.level === at)?.name;
      return `${at + 1} of ${total}${approver ? `, ${approver}` : ""}`;
    }
    case "draft":
      return "Not submitted yet";
    case "returned": {
      const by = level === null ? undefined : i.approvalLevels[level]?.name;
      return by ? `Returned by ${by}` : "Returned";
    }
    case "approved":
      return `All ${total} levels`;
    case "auto_approved":
      return `${i.chain.filter((c) => c.approvedAt).length} of ${total} levels approved`;
    case "not_submitted":
      return "Never submitted";
  }
}
