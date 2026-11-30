import { isApproved, isWithOfficer, type SubmissionStatus } from "./review";

/** 2.4 — a request's status on the cover page, from its worksheets' statuses. */
export type RequestStatus = "in_progress" | "completed" | "overdue";

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  in_progress: "In progress",
  completed: "Completed",
  overdue: "Overdue",
};

/** Completed once every worksheet is approved; overdue when the deadline passed before that. */
export function requestStatus(
  statuses: readonly SubmissionStatus[],
  deadlinePassed: boolean,
): RequestStatus {
  if (statuses.length > 0 && statuses.every(isApproved)) return "completed";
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
    approved: statuses.filter(isApproved).length,
    submitted: statuses.filter((s) => !isWithOfficer(s)).length,
  };
}
