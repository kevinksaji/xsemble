import { describe, expect, it } from "vitest";

import {
  approve,
  atDeadline,
  type ChainLink,
  levelSteps,
  returnAt,
  type ReviewState,
  stageSummary,
  stepperSteps,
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
    levelSteps(s, levels, chain(approvedUpTo)).map((step) => [
      step.label,
      step.person,
      step.state,
    ]);

  it("shows a draft with every level to come", () => {
    expect(steps(state("draft"))).toEqual([
      ["Head", "Head Lim", "upcoming"],
      ["DD", "DD Faisal", "upcoming"],
      ["Director", "Director Chen", "upcoming"],
    ]);
  });

  it("shows approvals done, with when, and the deciding level", () => {
    expect(steps(state("in_review", 1, 1), 1)).toEqual([
      ["Head", "Head Lim", "done"],
      ["DD", "DD Faisal", "current"],
      ["Director", "Director Chen", "upcoming"],
    ]);
    expect(levelSteps(state("in_review", 1, 1), levels, chain(1))[0].at).toBe(
      at,
    );
  });

  it("shows which level returned it, keeping earlier approvals", () => {
    expect(steps(state("returned", 1, 1), 1)).toEqual([
      ["Head", "Head Lim", "done"],
      ["DD", "DD Faisal", "returned"],
      ["Director", "Director Chen", "upcoming"],
    ]);
  });

  it("shows every level done once approved, and levels the deadline skipped as closed", () => {
    expect(steps(state("approved", null, 1), 3).map((s) => s[2])).toEqual([
      "done",
      "done",
      "done",
    ]);
    expect(steps(state("auto_approved", null, 1), 1)).toEqual([
      ["Head", "Head Lim", "done"],
      ["DD", "DD Faisal", "closed"],
      ["Director", "Director Chen", "closed"],
    ]);
    expect(steps(state("not_submitted")).map((s) => s[2])).toEqual([
      "closed",
      "closed",
      "closed",
    ]);
  });

  describe("the review list's stepper", () => {
    const sentAt = new Date("2026-12-08T01:00:00Z");
    const stepper = (s: ReviewState, approvedUpTo = 0, myLevel = 0) =>
      stepperSteps(s, levels, chain(approvedUpTo), sentAt, myLevel).map(
        (step) => [step.label, step.state, step.mine],
      );

    it("starts with the officer's step, then each level, marking the viewer's", () => {
      expect(stepper(state("in_review", 0, 1))).toEqual([
        ["Submitted", "done", false],
        ["Head", "current", true],
        ["DD", "upcoming", false],
        ["Director", "upcoming", false],
      ]);
      expect(
        stepperSteps(state("in_review", 0, 1), levels, chain(0), sentAt, 0)[0]
          .at,
      ).toBe(sentAt);
    });

    it("shows the officer's step as theirs while a draft or returned", () => {
      expect(stepper(state("draft"), 0, 2)).toEqual([
        ["With officer", "current", false],
        ["Head", "upcoming", false],
        ["DD", "upcoming", false],
        ["Director", "upcoming", true],
      ]);
      expect(stepper(state("returned", 1, 1), 1, 1)).toEqual([
        ["With officer", "current", false],
        ["Head", "done", false],
        ["DD", "returned", true],
        ["Director", "upcoming", false],
      ]);
    });

    it("closes the officer's step when the deadline came with nothing sent", () => {
      const neverSent = stepperSteps(
        state("auto_approved", null, 0),
        levels,
        chain(0),
        null,
        null,
      );
      expect(neverSent[0]).toMatchObject({
        label: "Not submitted",
        state: "closed",
        at: null,
      });
      expect(neverSent.some((s) => s.mine)).toBe(false);
    });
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
