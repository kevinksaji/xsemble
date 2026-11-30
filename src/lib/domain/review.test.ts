import { describe, expect, it } from "vitest";

import {
  approve,
  atDeadline,
  type ChainLink,
  progressSteps,
  returnAt,
  type ReviewState,
  stageSummary,
  submit,
  turnHolder,
} from "./review";

const state = (
  status: ReviewState["status"],
  currentLevel: number | null = null,
  round = 0,
): ReviewState => ({ status, currentLevel, round });

const next = (t: ReturnType<typeof submit>) => {
  if (!t.ok) throw new Error(`refused: ${t.reason}`);
  return t.next;
};

describe("the review cycle (3.4, 3.6, 4.3, 4.4)", () => {
  it("sends a draft to the first level", () => {
    expect(next(submit(state("draft")))).toEqual(state("in_review", 0, 1));
  });

  it("passes each approval to the next level, and approves after the last", () => {
    expect(next(approve(state("in_review", 0, 1), 0, 3))).toEqual(
      state("in_review", 1, 1),
    );
    expect(next(approve(state("in_review", 1, 1), 1, 3))).toEqual(
      state("in_review", 2, 1),
    );
    expect(next(approve(state("in_review", 2, 1), 2, 3))).toEqual(
      state("approved", null, 1),
    );
    expect(next(approve(state("in_review", 0, 1), 0, 1))).toEqual(
      state("approved", null, 1),
    );
  });

  it("returns to the officer and resumes at the level that returned it", () => {
    const returned = next(returnAt(state("in_review", 1, 1), 1));
    expect(returned).toEqual(state("returned", 1, 1));
    expect(next(submit(returned))).toEqual(state("in_review", 1, 2));
  });

  it("lets only the deciding level decide", () => {
    expect(approve(state("in_review", 1, 1), 0, 3)).toEqual({
      ok: false,
      reason: "level",
    });
    expect(returnAt(state("in_review", 1, 1), 2)).toEqual({
      ok: false,
      reason: "level",
    });
  });

  it("refuses moves the status does not allow", () => {
    expect(submit(state("in_review", 0, 1)).ok).toBe(false);
    expect(submit(state("approved", null, 1)).ok).toBe(false);
    expect(approve(state("draft"), 0, 3).ok).toBe(false);
    expect(approve(state("returned", 1, 1), 1, 3).ok).toBe(false);
    expect(returnAt(state("approved", null, 1), 0).ok).toBe(false);
  });

  it("knows whose turn it is", () => {
    expect(turnHolder(state("draft"))).toEqual({ kind: "officer" });
    expect(turnHolder(state("returned", 2, 1))).toEqual({ kind: "officer" });
    expect(turnHolder(state("in_review", 2, 1))).toEqual({
      kind: "approver",
      level: 2,
    });
    expect(turnHolder(state("approved", null, 1))).toBeNull();
    expect(turnHolder(state("not_submitted"))).toBeNull();
  });
});

describe("the deadline (5.1)", () => {
  it("auto-approves anything in review, at any level", () => {
    expect(atDeadline(state("in_review", 2, 1), false)).toEqual(
      state("auto_approved", null, 1),
    );
  });

  it("auto-approves a filled draft or returned worksheet, and closes an empty one", () => {
    expect(atDeadline(state("draft"), true).status).toBe("auto_approved");
    expect(atDeadline(state("returned", 1, 1), true)).toEqual(
      state("auto_approved", null, 1),
    );
    expect(atDeadline(state("draft"), false).status).toBe("not_submitted");
    expect(atDeadline(state("returned", 1, 1), false).status).toBe(
      "not_submitted",
    );
  });

  it("leaves finished worksheets alone", () => {
    const approved = state("approved", null, 1);
    expect(atDeadline(approved, true)).toBe(approved);
    expect(atDeadline(state("not_submitted"), true).status).toBe(
      "not_submitted",
    );
  });
});

describe("approval progress (4.5)", () => {
  const levels = [{ name: "Head" }, { name: "DD" }, { name: "Director" }];
  const at = new Date("2026-11-01T02:00:00Z");
  const chain = (approvedUpTo: number): ChainLink[] =>
    ["Head Lim", "DD Faisal", "Director Chen"].map((name, level) => ({
      level,
      personId: `p${level}`,
      name,
      approvedAt: level < approvedUpTo ? at : null,
    }));
  const steps = (s: ReviewState, approvedUpTo = 0) =>
    progressSteps({
      state: s,
      levels,
      chain: chain(approvedUpTo),
      officerName: "Sarah Tan",
      lastSubmittedAt: at,
      decidedAt: at,
    }).map((step) => [step.label, step.person, step.state]);

  it("shows a draft with the officer and every level to come", () => {
    expect(steps(state("draft"))).toEqual([
      ["Submitted", "Sarah Tan", "current"],
      ["Head", "Head Lim", "upcoming"],
      ["DD", "DD Faisal", "upcoming"],
      ["Director", "Director Chen", "upcoming"],
      ["Approved", null, "upcoming"],
    ]);
  });

  it("shows approvals done and the deciding level", () => {
    expect(steps(state("in_review", 1, 1), 1)).toEqual([
      ["Submitted", "Sarah Tan", "done"],
      ["Head", "Head Lim", "done"],
      ["DD", "DD Faisal", "current"],
      ["Director", "Director Chen", "upcoming"],
      ["Approved", null, "upcoming"],
    ]);
  });

  it("shows which level returned it, keeping earlier approvals", () => {
    expect(steps(state("returned", 1, 1), 1)).toEqual([
      ["Submitted", "Sarah Tan", "current"],
      ["Head", "Head Lim", "done"],
      ["DD", "DD Faisal", "returned"],
      ["Director", "Director Chen", "upcoming"],
      ["Approved", null, "upcoming"],
    ]);
    expect(steps(state("in_review", 1, 2), 1)[0][0]).toBe("Resubmitted");
  });

  it("shows the outcome, and levels the deadline skipped as closed", () => {
    expect(steps(state("approved", null, 1), 3).map((s) => s[2])).toEqual([
      "done",
      "done",
      "done",
      "done",
      "done",
    ]);
    expect(steps(state("auto_approved", null, 1), 1)).toEqual([
      ["Submitted", "Sarah Tan", "done"],
      ["Head", "Head Lim", "done"],
      ["DD", "DD Faisal", "closed"],
      ["Director", "Director Chen", "closed"],
      ["Auto-approved", null, "done"],
    ]);
    expect(steps(state("not_submitted"))[0][2]).toBe("closed");
    expect(steps(state("not_submitted")).at(-1)).toEqual([
      "Not submitted",
      null,
      "closed",
    ]);
  });

  it("sums up where a worksheet is, for tables", () => {
    expect(stageSummary(state("in_review", 1, 1), levels, chain(1))).toEqual({
      title: "DD (2 of 3)",
      detail: "DD Faisal",
    });
    expect(stageSummary(state("returned", 2, 1), levels, chain(2))).toEqual({
      title: "Returned by Director",
      detail: "With the officer",
    });
    expect(stageSummary(state("draft"), levels, [])).toEqual({
      title: "With the officer",
      detail: "Not submitted yet",
    });
    expect(
      stageSummary(state("auto_approved", null, 1), levels, chain(1)).detail,
    ).toBe("1 of 3 levels approved");
  });
});
