import { describe, expect, it } from "vitest";

import {
  compareProjects,
  mismatchProblems,
  onProjects,
  projectKey,
  repeatedProjects,
} from "./project";

describe("project identity (2.3)", () => {
  it("ignores case and spacing", () => {
    expect(projectKey("  HR   Portal 2 ")).toBe("hr portal 2");
    expect(projectKey("hr portal 2")).toBe(projectKey("HR Portal 2"));
  });

  it("finds repeated names as first written, skipping blanks", () => {
    expect(
      repeatedProjects(["HR Portal 2", " hr portal 2", "Payroll", "", " ", ""]),
    ).toEqual(["HR Portal 2"]);
    expect(repeatedProjects(["A", "B"])).toEqual([]);
  });
});

describe("pre-fill needs the recipients on exactly the source's projects", () => {
  it("is exact when both sides have the same projects, in any order or spelling", () => {
    expect(compareProjects(["A", "B"], ["b ", "a"])).toEqual({
      missing: [],
      extra: [],
      exact: true,
    });
  });

  it("reports source projects with no recipient, and recipients the source lacks", () => {
    expect(compareProjects(["A", "B", "C"], ["a", "D"])).toEqual({
      missing: ["B", "C"],
      extra: ["D"],
      exact: false,
    });
  });

  it("explains a mismatch, and says nothing when exact", () => {
    expect(mismatchProblems("Q3", compareProjects(["A"], ["A"]))).toEqual([]);
    expect(
      mismatchProblems("Q3", compareProjects(["A", "B"], ["B", "C"])),
    ).toEqual([
      "Pre-fill from Q3 needs a group whose selected recipients are on exactly its projects. Create a group first.",
      "No recipient on: A",
      "Not in Q3: C",
    ]);
  });
});

describe("choosing recipients by project", () => {
  it("picks the members on any of the projects, ignoring spelling", () => {
    const members = [
      { id: "1", project: "HR Portal 2" },
      { id: "2", project: "Payroll" },
      { id: "3", project: "Radar" },
    ];
    expect(
      onProjects(members, ["radar ", "hr  portal 2"]).map((m) => m.id),
    ).toEqual(["1", "3"]);
    expect(onProjects(members, [])).toEqual([]);
  });
});
