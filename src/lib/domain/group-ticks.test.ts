import { describe, expect, it } from "vitest";

import { keepTicks } from "./group-ticks";

describe("ticks after editing the group (2.11)", () => {
  const before = [
    { id: "r1", personId: "sarah" },
    { id: "r2", personId: "bryan" },
    { id: "r3", personId: "nicole" },
  ];

  it("keeps each person's tick when the member rows are replaced", () => {
    const after = [
      { id: "n1", personId: "sarah" },
      { id: "n2", personId: "bryan" },
      { id: "n3", personId: "nicole" },
    ];
    expect(keepTicks(before, after, ["r1", "r3"])).toEqual(["n1", "n3"]);
  });

  it("drops removed members and ticks new ones", () => {
    const after = [
      { id: "r1", personId: "sarah" },
      { id: "r2", personId: "bryan" },
      { id: "r4", personId: "aisha" },
    ];
    expect(keepTicks(before, after, ["r1", "r3"])).toEqual(["r1", "r4"]);
  });
});
