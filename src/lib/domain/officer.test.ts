import { describe, expect, it } from "vitest";

import {
  compareOfficers,
  mismatchProblems,
  nameKey,
  repeatedNames,
} from "./officer";

describe("officer identity (2.1)", () => {
  it("ignores case and spacing", () => {
    expect(nameKey("  Sarah   Tan ")).toBe("sarah tan");
    expect(nameKey("sarah tan")).toBe(nameKey("Sarah Tan"));
  });

  it("finds repeated names as first written, skipping blanks", () => {
    expect(
      repeatedNames(["Sarah Tan", " sarah tan", "Bryan Koh", "", " ", ""]),
    ).toEqual(["Sarah Tan"]);
    expect(repeatedNames(["A", "B"])).toEqual([]);
  });
});

describe("pre-fill needs the recipients to be exactly the source's officers", () => {
  it("is exact when both sides have the same officers, in any order or spelling", () => {
    expect(compareOfficers(["A", "B"], ["b ", "a"])).toEqual({
      missing: [],
      extra: [],
      ambiguous: [],
      exact: true,
    });
  });

  it("reports source officers not selected, and recipients the source lacks", () => {
    expect(compareOfficers(["A", "B", "C"], ["a", "D"])).toEqual({
      missing: ["B", "C"],
      extra: ["D"],
      ambiguous: [],
      exact: false,
    });
  });

  it("refuses two recipients with the same name, whose rows can't be told apart", () => {
    expect(compareOfficers(["A"], ["A", "a "])).toMatchObject({
      ambiguous: ["A"],
      exact: false,
    });
  });

  it("explains a mismatch, and says nothing when exact", () => {
    expect(mismatchProblems("Q3", compareOfficers(["A"], ["A"]))).toEqual([]);
    expect(
      mismatchProblems("Q3", compareOfficers(["A", "B"], ["B", "C"])),
    ).toEqual([
      "Pre-fill from Q3 needs the ticked recipients to be exactly its officers (the PMC column). Tick exactly those officers, or choose a group that has them.",
      "Not a ticked recipient: A",
      "Not in Q3: C",
    ]);
  });
});
