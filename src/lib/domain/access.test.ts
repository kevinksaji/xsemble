import { describe, expect, it } from "vitest";

import {
  threadMember,
  viewerOf,
  worksheetAccess,
  type WorksheetParties,
} from "./access";
import type { ReviewState } from "./review";

const parties = (
  state: ReviewState,
  deadlinePassed = false,
): WorksheetParties => ({
  officerPersonId: "sarah",
  chain: [
    { level: 0, personId: "head" },
    { level: 1, personId: "dd" },
  ],
  state,
  deadlinePassed,
});
const draft: ReviewState = { status: "draft", currentLevel: null, round: 0 };
const withDd: ReviewState = { status: "in_review", currentLevel: 1, round: 1 };
const person = (personId: string, isPmo = false) => ({
  personId,
  role: isPmo ? ("pmo" as const) : ("member" as const),
});

describe("who sees a worksheet", () => {
  it("shows the officer their own worksheet only", () => {
    expect(viewerOf(parties(draft), person("sarah"), "officer")).toEqual({
      kind: "officer",
    });
    expect(viewerOf(parties(draft), person("dd"), "officer")).toBeNull();
  });

  it("shows an approver the worksheet once it has been submitted (4.1)", () => {
    expect(viewerOf(parties(draft), person("dd"), "approver")).toBeNull();
    expect(viewerOf(parties(withDd), person("head"), "approver")).toEqual({
      kind: "approver",
      levels: [0],
    });
    expect(viewerOf(parties(withDd), person("bryan"), "approver")).toBeNull();
  });

  it("shows any PMO the follow-up view, and nobody else", () => {
    expect(viewerOf(parties(draft), person("pat", true), "pmo")).toEqual({
      kind: "pmo",
    });
    expect(viewerOf(parties(draft), person("sarah"), "pmo")).toBeNull();
  });

  it("keeps the remarks thread to the officer and the approvers (3.3)", () => {
    expect(threadMember(parties(withDd), person("sarah"))).toEqual({
      kind: "officer",
    });
    expect(threadMember(parties(withDd), person("head"))?.kind).toBe(
      "approver",
    );
    expect(threadMember(parties(withDd), person("pat", true))).toBeNull();
    expect(threadMember(parties(draft), person("dd"))).toBeNull();
  });
});

describe("what each party may do", () => {
  it("lets the officer edit, set details and remark while it is theirs", () => {
    expect(worksheetAccess(parties(draft), { kind: "officer" })).toEqual({
      canEditValues: true,
      canEditDetails: true,
      canEditChain: true,
      canDecide: false,
      canRemark: true,
      inThread: true,
    });
    const returned: ReviewState = {
      status: "returned",
      currentLevel: 1,
      round: 1,
    };
    expect(
      worksheetAccess(parties(returned), { kind: "officer" }).canEditChain,
    ).toBe(false);
    expect(
      worksheetAccess(parties(withDd), { kind: "officer" }).canEditValues,
    ).toBe(false);
  });

  it("lets only the deciding approver edit values, decide and remark (4.2)", () => {
    const dd = worksheetAccess(parties(withDd), {
      kind: "approver",
      levels: [1],
    });
    expect(dd).toMatchObject({
      canEditValues: true,
      canDecide: true,
      canRemark: true,
      canEditDetails: false,
    });
    const head = worksheetAccess(parties(withDd), {
      kind: "approver",
      levels: [0],
    });
    expect(head).toMatchObject({
      canEditValues: false,
      canDecide: false,
      canRemark: false,
      inThread: true,
    });
  });

  it("closes everything at the deadline, and gives the PMO nothing", () => {
    expect(
      Object.values(
        worksheetAccess(parties(withDd, true), {
          kind: "approver",
          levels: [1],
        }),
      ).filter(Boolean),
    ).toEqual([true]); // still in the thread, nothing else
    expect(
      Object.values(worksheetAccess(parties(draft), { kind: "pmo" })).some(
        Boolean,
      ),
    ).toBe(false);
  });
});
