/** status model — stored submission statuses. */
export const SUBMISSION_STATUSES = [
  "draft",
  "submitted",
  "returned",
  "resubmitted",
  "approved",
  "auto_approved",
  "not_submitted",
] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const AWAITING_REVIEW: readonly SubmissionStatus[] = [
  "submitted",
  "resubmitted",
];
export const APPROVED: readonly SubmissionStatus[] = [
  "approved",
  "auto_approved",
];
export const OFFICER_EDITABLE: readonly SubmissionStatus[] = [
  "draft",
  "returned",
];
/** Worksheets still on the Officer's side: not (yet) submitted, or never submitted. */
export const WITH_OFFICER: readonly SubmissionStatus[] = [
  ...OFFICER_EDITABLE,
  "not_submitted",
];

/** status model — Submitted and Resubmitted both display as "Awaiting review". */
export const STATUS_LABELS: Record<SubmissionStatus, string> = {
  draft: "Draft",
  submitted: "Awaiting review",
  resubmitted: "Awaiting review",
  returned: "Returned",
  approved: "Approved",
  auto_approved: "Auto-approved",
  not_submitted: "Not submitted",
};

export type StatusTone = "neutral" | "info" | "warning" | "success" | "danger";

export const STATUS_TONES: Record<SubmissionStatus, StatusTone> = {
  draft: "neutral",
  submitted: "info",
  resubmitted: "info",
  returned: "warning",
  approved: "success",
  auto_approved: "success",
  not_submitted: "danger",
};

export type SubmissionAction = "submit" | "return" | "approve";

export type Transition =
  { ok: true; next: SubmissionStatus } | { ok: false; reason: string };

/**
 * The officer/AO state machine. Deadline handling is separate (`deadlineOutcome`).
 * - 3.4 submit: Draft → Submitted
 * - 3.6 resubmit: Returned → Resubmitted
 * - 4.3 return: Submitted/Resubmitted → Returned
 * - 4.4 approve: Submitted/Resubmitted → Approved
 */
export function transition(
  current: SubmissionStatus,
  action: SubmissionAction,
): Transition {
  switch (action) {
    case "submit":
      if (current === "draft") return { ok: true, next: "submitted" };
      if (current === "returned") return { ok: true, next: "resubmitted" };
      return {
        ok: false,
        reason: `A ${STATUS_LABELS[current].toLowerCase()} worksheet cannot be submitted`,
      };
    case "return":
    case "approve":
      if (AWAITING_REVIEW.includes(current))
        return {
          ok: true,
          next: action === "return" ? "returned" : "approved",
        };
      return {
        ok: false,
        reason: `Only worksheets awaiting review can be ${action === "return" ? "returned" : "approved"}`,
      };
  }
}

/**
 * 5.1:
 * - Submitted / Resubmitted → Auto-approved
 * - Draft / Returned with any values → Auto-approved as filled
 * - Draft / Returned with no values → Not submitted
 * - decided statuses are unchanged
 */
export function deadlineOutcome(
  current: SubmissionStatus,
  hasValues: boolean,
): SubmissionStatus {
  if (AWAITING_REVIEW.includes(current)) return "auto_approved";
  if (OFFICER_EDITABLE.includes(current))
    return hasValues ? "auto_approved" : "not_submitted";
  return current;
}

/** 3.3 / 4.3 — which party may write remarks right now: the Officer while drafting, the AO while reviewing. */
export function remarkTurn(
  status: SubmissionStatus,
): "officer" | "approver" | null {
  if (OFFICER_EDITABLE.includes(status)) return "officer";
  if (AWAITING_REVIEW.includes(status)) return "approver";
  return null;
}

/** 2.4 request status. */
export type RequestStatus = "in_progress" | "completed" | "overdue";

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  in_progress: "In progress",
  completed: "Completed",
  overdue: "Overdue",
};

export function requestStatus(
  statuses: readonly SubmissionStatus[],
  deadlinePassed: boolean,
): RequestStatus {
  const allApproved =
    statuses.length > 0 && statuses.every((s) => APPROVED.includes(s));
  if (allApproved) return "completed";
  return deadlinePassed ? "overdue" : "in_progress";
}

export type RequestProgress = {
  total: number;
  approved: number;
  submitted: number;
};

/** 2.4 cover page progress: approved / total, with the submitted count beside it. */
export function requestProgress(
  statuses: readonly SubmissionStatus[],
): RequestProgress {
  return {
    total: statuses.length,
    approved: statuses.filter((s) => APPROVED.includes(s)).length,
    submitted: statuses.filter((s) => !WITH_OFFICER.includes(s)).length,
  };
}
