import { describe, expect, it } from "vitest";

import { canView, remarkParticipant } from "./submissions";

const sub = { officerPersonId: "sarah", approverPersonId: "chen" };
const person = (personId: string, isPmo = false) => ({ personId, isPmo });

describe("3.3 the remarks thread is private to the officer and their AO", () => {
  it("lets the officer and the Approving Officer in", () => {
    expect(remarkParticipant(sub, person("sarah"))).toBe("officer");
    expect(remarkParticipant(sub, person("chen"))).toBe("approver");
  });

  it("keeps the PMO out, although the PMO can view the worksheet", () => {
    expect(canView(sub, person("pat", true))).toBe("pmo");
    expect(remarkParticipant(sub, person("pat", true))).toBeNull();
  });

  it("lets a PMO in when they are the officer or the AO themselves", () => {
    expect(remarkParticipant(sub, person("sarah", true))).toBe("officer");
    expect(remarkParticipant(sub, person("chen", true))).toBe("approver");
  });

  it("keeps everyone else out, and has no AO before one is chosen", () => {
    expect(remarkParticipant(sub, person("bryan"))).toBeNull();
    expect(
      remarkParticipant(
        { officerPersonId: "sarah", approverPersonId: null },
        person("chen"),
      ),
    ).toBeNull();
  });
});
