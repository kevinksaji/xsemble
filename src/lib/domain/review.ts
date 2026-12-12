/**
 * The review cycle (3.4, 3.6, Epic 4, 5.1): one place that knows a worksheet's statuses, whose
 * turn it is, how it moves between the officer and the levels of its approval chain, and how
 * that reads as progress. Pure, so it is unit-tested; repositories apply it.
 *
 *   draft ──submit──► in_review (level 0) ──approve──► in_review (level 1) … ──approve (last)──► approved
 *                           │                                │
 *                           └────return────► returned ◄──────┘   (keeps the level that returned it)
 *   returned ──submit──► in_review at that same level (earlier levels keep their approvals, 4.3)
 *   At the deadline (5.1): in review → auto_approved; a draft or returned worksheet → auto_approved
 *   when it has values, otherwise not_submitted.
 */

export const SUBMISSION_STATUSES = [
  "draft",
  "in_review",
  "returned",
  "approved",
  "auto_approved",
  "not_submitted",
] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const STATUS_LABELS: Record<SubmissionStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  returned: "Returned",
  approved: "Approved",
  auto_approved: "Auto-approved",
  not_submitted: "Not submitted",
};

export type StatusTone = "neutral" | "info" | "warning" | "success" | "danger";

export const STATUS_TONES: Record<SubmissionStatus, StatusTone> = {
  draft: "neutral",
  in_review: "info",
  returned: "warning",
  approved: "success",
  auto_approved: "success",
  not_submitted: "danger",
};

/** Where a worksheet is: its status, the level deciding (or resumed at), and how often submitted. */
export type ReviewState = {
  status: SubmissionStatus;
  /** In review: the level deciding. Returned: the level it resumes at. Otherwise null. */
  currentLevel: number | null;
  /** Times submitted; above 1 means resubmitted. */
  round: number;
};

/** A worksheet's review state, from its stored columns. */
export function reviewStateOf(row: {
  status: SubmissionStatus;
  currentLevel: number | null;
  reviewRound: number;
}): ReviewState {
  return {
    status: row.status,
    currentLevel: row.currentLevel,
    round: row.reviewRound,
  };
}

/** 2.8 — counted as approved: in the Master Worksheet, finished for the PMO. */
export function isApproved(status: SubmissionStatus): boolean {
  return status === "approved" || status === "auto_approved";
}

/** Not (or never) submitted: still the officer's, or closed without being sent. */
export function isWithOfficer(status: SubmissionStatus): boolean {
  return (
    status === "draft" || status === "returned" || status === "not_submitted"
  );
}

/** Decided for good: approved, auto-approved or closed as not submitted. */
export function isFinished(status: SubmissionStatus): boolean {
  return isApproved(status) || status === "not_submitted";
}

/** Whoever may act on the worksheet now: the officer, or the approver at one level. */
type TurnHolder = { kind: "officer" } | { kind: "approver"; level: number };

export function turnHolder(state: ReviewState): TurnHolder | null {
  if (state.status === "draft" || state.status === "returned")
    return { kind: "officer" };
  if (state.status === "in_review" && state.currentLevel !== null)
    return { kind: "approver", level: state.currentLevel };
  return null;
}

type Transition =
  { ok: true; next: ReviewState } | { ok: false; reason: "status" | "level" };

/** 3.4 / 3.6 — a draft goes to the first level; a returned worksheet back to the level that returned it. */
export function submit(state: ReviewState): Transition {
  if (state.status !== "draft" && state.status !== "returned")
    return { ok: false, reason: "status" };
  return {
    ok: true,
    next: {
      status: "in_review",
      currentLevel: state.status === "returned" ? (state.currentLevel ?? 0) : 0,
      round: state.round + 1,
    },
  };
}

/** 4.4 — the deciding level approves: on to the next level, or approved after the last. */
export function approve(
  state: ReviewState,
  level: number,
  levels: number,
): Transition {
  if (state.status !== "in_review") return { ok: false, reason: "status" };
  if (state.currentLevel !== level) return { ok: false, reason: "level" };
  const last = level >= levels - 1;
  return {
    ok: true,
    next: last
      ? { status: "approved", currentLevel: null, round: state.round }
      : { status: "in_review", currentLevel: level + 1, round: state.round },
  };
}

/** 4.3 — the deciding level returns it to the officer; resubmitting resumes at this level. */
export function returnAt(state: ReviewState, level: number): Transition {
  if (state.status !== "in_review") return { ok: false, reason: "status" };
  if (state.currentLevel !== level) return { ok: false, reason: "level" };
  return {
    ok: true,
    next: { status: "returned", currentLevel: level, round: state.round },
  };
}

/** 5.1 — what the deadline does to a worksheet that is not finished. */
export function atDeadline(
  state: ReviewState,
  hasValues: boolean,
): ReviewState {
  if (isFinished(state.status)) return state;
  const status =
    state.status === "in_review" || hasValues
      ? "auto_approved"
      : "not_submitted";
  return { status, currentLevel: null, round: state.round };
}

// ─── Progress (4.5) ─────────────────────────────────────────────────────────────

/** One link of a worksheet's approval chain: who decides at a level, and when they approved. */
export type ChainLink = {
  level: number;
  personId: string;
  name: string;
  approvedAt: Date | null;
};

export type StepState =
  | "done"
  | "current"
  | "returned"
  | "upcoming"
  /** It will not happen: the deadline closed the worksheet first. */
  | "closed";

export type ProgressStep = {
  key: string;
  /** The level's name. */
  label: string;
  /** The approver at this level, when known. */
  person: string | null;
  state: StepState;
  at: Date | null;
};

/**
 * 4.5 — one step per approval level: approved (with who and when), the level it is with, the
 * level that returned it, levels still to come, or levels the deadline closed. Approvals kept
 * from before a return still show as done. The approval progress card and the tables' progress
 * bar both show these.
 */
export function levelSteps(
  state: ReviewState,
  levels: readonly { name: string }[],
  chain: readonly ChainLink[],
): ProgressStep[] {
  const finished = isFinished(state.status);
  return levels.map((level, index): ProgressStep => {
    const link = chain.find((c) => c.level === index);
    const step = (stepState: StepState, at: Date | null = null) => ({
      key: `level-${index}`,
      label: level.name,
      person: link?.name ?? null,
      state: stepState,
      at,
    });
    if (link?.approvedAt) return step("done", link.approvedAt);
    if (state.currentLevel === index)
      return step(state.status === "returned" ? "returned" : "current");
    return step(finished ? "closed" : "upcoming");
  });
}

/** A step of the review list's stepper: the submission, then each level. */
export type StepperStep = ProgressStep & {
  /** The level the viewer approves at ("Head (you)"). */
  mine: boolean;
};

/**
 * 4.5 — the review list's stepper: the officer's step, then `levelSteps`. It reads **Submitted**
 * once sent (with when it was last sent), **With officer** while a draft or returned, and **Not
 * submitted** when the deadline came with nothing sent. `myLevel` marks the viewer's own level.
 */
export function stepperSteps(
  state: ReviewState,
  levels: readonly { name: string }[],
  chain: readonly ChainLink[],
  lastSubmittedAt: Date | null,
  myLevel: number | null,
): StepperStep[] {
  const stepState = submittedState(state);
  const submitted: StepperStep = {
    key: "submitted",
    label: SUBMITTED_LABELS[stepState],
    person: null,
    state: stepState,
    at: stepState === "done" ? lastSubmittedAt : null,
    mine: false,
  };
  return [
    submitted,
    ...levelSteps(state, levels, chain).map((step, level) => ({
      ...step,
      mine: level === myLevel,
    })),
  ];
}

/** The officer's step: theirs while a draft or returned; done once sent; closed if never sent. */
function submittedState({
  status,
  round,
}: ReviewState): "current" | "done" | "closed" {
  if (status === "draft" || status === "returned") return "current";
  return round > 0 ? "done" : "closed";
}

const SUBMITTED_LABELS = {
  current: "With officer",
  done: "Submitted",
  closed: "Not submitted",
} as const;

/**
 * 4.5 — where a worksheet is, in two short lines for tables: "DD (2 of 3)" and its approver,
 * "Returned by DD", "Approved" with how many levels approved …
 */
export function stageSummary(
  state: ReviewState,
  levels: readonly { name: string }[],
  chain: readonly ChainLink[],
): { title: string; detail: string | null } {
  const total = levels.length;
  const at = (level: number | null) =>
    level === null ? undefined : levels[level]?.name;
  const approvedCount = chain.filter((c) => c.approvedAt).length;
  switch (state.status) {
    case "draft":
      return { title: "With the officer", detail: "Not submitted yet" };
    case "in_review": {
      const level = state.currentLevel ?? 0;
      return {
        title: `${at(level) ?? "Review"} (${level + 1} of ${total})`,
        detail: chain.find((c) => c.level === level)?.name ?? null,
      };
    }
    case "returned":
      return {
        title: `Returned by ${at(state.currentLevel) ?? "an approver"}`,
        detail: "With the officer",
      };
    case "approved":
      return { title: "Approved", detail: `All ${total} levels` };
    case "auto_approved":
      return {
        title: "Auto-approved",
        detail: `${approvedCount} of ${total} levels approved`,
      };
    case "not_submitted":
      return { title: "Not submitted", detail: null };
  }
}
