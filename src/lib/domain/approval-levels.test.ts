import { describe, expect, it } from "vitest";

import {
  approvalLevelsSchema,
  chainRuleIssues,
  DEFAULT_APPROVAL_LEVELS,
  levelRuleIssues,
} from "./approval-levels";

describe("approval levels (2.1)", () => {
  it("accepts the default Head, DD and Director", () => {
    expect(levelRuleIssues(DEFAULT_APPROVAL_LEVELS)).toEqual([]);
  });

  it("needs one to ten named levels, with names unique ignoring case", () => {
    expect(levelRuleIssues([])).toEqual([
      { index: null, message: "Add at least one approval level" },
    ]);
    expect(
      levelRuleIssues(
        Array.from({ length: 11 }, (_, i) => ({ name: `L${i}` })),
      ),
    ).toEqual([
      { index: null, message: "A request can have at most 10 approval levels" },
    ]);
    expect(
      levelRuleIssues([{ name: "Head" }, { name: " " }, { name: "head" }]),
    ).toEqual([
      { index: 1, message: "Level 2 needs a name" },
      { index: 2, message: 'Two levels are called "head"' },
    ]);
  });

  it("reports each problem at its level, and re-parses its own output", () => {
    const parsed = approvalLevelsSchema.safeParse([
      { name: " Head " },
      { name: "" },
    ]);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0].path).toEqual([1, "name"]);
    const ok = approvalLevelsSchema.parse([{ name: " Head " }]);
    expect(ok).toEqual([{ name: "Head" }]);
    expect(approvalLevelsSchema.parse(ok)).toEqual(ok);
  });
});

describe("an officer's approval chain (3.4)", () => {
  it("needs a different person at each level, never the officer", () => {
    expect(chainRuleIssues(["a", "b", "c"], 3, "me")).toEqual([]);
    expect(chainRuleIssues(["a", null], 3, "me")).toEqual([
      { level: 1, rule: "missing" },
      { level: 2, rule: "missing" },
    ]);
    expect(chainRuleIssues(["me", "a", "a"], 3, "me")).toEqual([
      { level: 0, rule: "self" },
      { level: 2, rule: "repeated" },
    ]);
  });
});
