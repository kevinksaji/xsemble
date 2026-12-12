import type { InboxRow } from "@/data/worksheets";
import { isApproved, type StatusTone } from "@/lib/domain/review";

/**
 * 4.1 — the review list's rules, pure so they are unit-tested: which bucket a worksheet is in from
 * the approver's side, how worksheets group into one card per collation request, and the words
 * each card and row shows.
 */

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

/** 4.1 — the Status filter's buckets. */
export const STATUS_BUCKETS = [
  "all",
  "mine",
  "others",
  "officer",
  "approved",
] as const;
export type StatusBucket = (typeof STATUS_BUCKETS)[number];

export function matchesStatus(i: InboxRow, bucket: StatusBucket): boolean {
  switch (bucket) {
    case "all":
      return true;
    case "mine":
      return isAwaitingMe(i);
    case "others":
      return isWithOtherLevels(i);
    case "officer":
      return isWithOfficer(i);
    case "approved":
      return isApproved(i.status);
  }
}

/**
 * 4.1 — where a worksheet is, said from the approver's side: theirs to decide, with which level,
 * with the officer, or how it ended. Who has it and when is in the progress stepper.
 */
export function queueStatus(i: InboxRow): { label: string; tone: StatusTone } {
  // Orange draws the eye to what needs the viewer; who else has it is grey.
  if (isAwaitingMe(i)) return { label: "Awaiting you", tone: "warning" };
  switch (i.status) {
    case "in_review": {
      const level = i.approvalLevels[i.review.currentLevel ?? 0]?.name;
      return { label: level ? `With ${level}` : "In review", tone: "neutral" };
    }
    case "draft":
    case "returned":
      return { label: "With officer", tone: "neutral" };
    case "approved":
      return { label: "Approved by all", tone: "success" };
    case "auto_approved":
      return { label: "Auto-approved", tone: "success" };
    case "not_submitted":
      return { label: "Not submitted", tone: "danger" };
  }
}

/** What a card needs from each of its rows: the request they belong to. */
type CardRow = Pick<
  InboxRow,
  | "requestRef"
  | "requestName"
  | "deadlineDate"
  | "deadlineAt"
  | "deadlinePassed"
  | "daysLeft"
> & { groupName: string | null };

/** 4.1 — one collation request's card: its header facts and the viewer's worksheets in it. */
export type RequestCard<Row extends CardRow> = {
  /** The request's ref: names can repeat, refs cannot. */
  ref: string;
  name: string;
  groupName: string | null;
  deadlineDate: string;
  deadlineAt: Date;
  daysLeft: number;
  /** The deadline has passed: every worksheet in it is decided (5.1). */
  past: boolean;
  rows: Row[];
};

/**
 * 4.1 — the rows as one card per request, in the order rows first appear within a request. Active
 * requests come first, soonest deadline first; past ones after, most recent deadline first.
 */
export function requestCards<Row extends CardRow>(
  rows: readonly Row[],
): RequestCard<Row>[] {
  const cards = new Map<string, RequestCard<Row>>();
  for (const row of rows) {
    const card = cards.get(row.requestRef);
    if (card) card.rows.push(row);
    else
      cards.set(row.requestRef, {
        ref: row.requestRef,
        name: row.requestName,
        groupName: row.groupName,
        deadlineDate: row.deadlineDate,
        deadlineAt: row.deadlineAt,
        daysLeft: row.daysLeft,
        past: row.deadlinePassed,
        rows: [row],
      });
  }
  return [...cards.values()].sort(byCardOrder);
}

function byCardOrder(a: RequestCard<CardRow>, b: RequestCard<CardRow>) {
  if (a.past !== b.past) return a.past ? 1 : -1;
  const sooner = a.deadlineAt.getTime() - b.deadlineAt.getTime();
  return (a.past ? -sooner : sooner) || a.ref.localeCompare(b.ref);
}

/** 4.1 — "1 of 4 fully approved": approved or auto-approved, of the viewer's worksheets. */
export function requestProgress(rows: readonly Pick<InboxRow, "status">[]): {
  approved: number;
  total: number;
} {
  return {
    approved: rows.filter((r) => isApproved(r.status)).length,
    total: rows.length,
  };
}

/** 4.1 — the time left before an open request's deadline. */
export function timeLeft(daysLeft: number): string {
  if (daysLeft <= 0) return "Due today";
  return daysLeft === 1 ? "1 day left" : `${daysLeft} days left`;
}

/**
 * 4.1 — the search box: the request, the officer, the project, the department or the group,
 * ignoring case. An empty search matches every row.
 */
export function matchesSearch(
  i: Pick<
    InboxRow,
    "requestName" | "officerName" | "project" | "department"
  > & { groupName: string | null },
  query: string,
): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  return [i.requestName, i.officerName, i.project, i.department, i.groupName]
    .filter((text): text is string => Boolean(text))
    .some((text) => text.toLocaleLowerCase().includes(needle));
}

/** 4.4 — where approving at the viewer's level sends a worksheet: the next level, or null after the last. */
export function nextLevelOf(
  i: Pick<InboxRow, "myLevel" | "approvalLevels">,
): string | null {
  return i.myLevel === null
    ? null
    : (i.approvalLevels[i.myLevel + 1]?.name ?? null);
}
