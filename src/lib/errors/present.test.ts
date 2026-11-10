import { describe, expect, it } from "vitest";

import { errorMessage } from "./catalog";
import { failureFromThrown, presentFailure } from "./present";
import { failure } from "./result";

describe("presentFailure", () => {
  it("leaves input problems to a form that shows them, and toasts them elsewhere", () => {
    const taken = failure("group_name_taken", { field: "name" });
    expect(presentFailure(taken, { inline: true })).toEqual({
      toast: null,
      recovery: "none",
    });
    expect(presentFailure(taken).toast).toEqual({
      message: errorMessage("group_name_taken"),
      description: undefined,
      persistent: false,
    });
  });

  it("still toasts what a form cannot fix, even inline", () => {
    const stale = presentFailure(failure("worksheet_stale"), { inline: true });
    expect(stale).toMatchObject({
      toast: { persistent: true },
      recovery: "reload",
    });
    expect(
      presentFailure(failure("forbidden"), { inline: true }).toast,
    ).not.toBeNull();
  });

  it("refreshes when the state moved on, and signs in when the session ended", () => {
    expect(presentFailure(failure("worksheet_deadline_passed")).recovery).toBe(
      "refresh",
    );
    expect(presentFailure(failure("not_found")).recovery).toBe("refresh");
    expect(presentFailure(failure("unauthenticated")).recovery).toBe("sign_in");
  });

  it("keeps unexpected failures on screen with their reference", () => {
    expect(
      presentFailure({ ...failure("unexpected"), ref: "AB12C-DE34F" }).toast,
    ).toEqual({
      message: errorMessage("unexpected"),
      description: "Reference: AB12C-DE34F",
      persistent: true,
    });
  });

  it("lists whole-form problems under the message", () => {
    const rejected = failure("prefill_rejected", {
      params: { source: "budget.xlsx" },
      fieldErrors: { "": ["Row 2 has no PMC.", "Row 3 has no PMC."] },
    });
    expect(presentFailure(rejected).toast?.description).toBe(
      "Row 2 has no PMC. Row 3 has no PMC.",
    );
  });
});

describe("failureFromThrown", () => {
  it("reads a failed fetch or being offline as a connection problem", () => {
    expect(
      failureFromThrown(new TypeError("Failed to fetch"), { online: true }),
    ).toEqual(failure("connection_failed"));
    expect(failureFromThrown(new Error("x"), { online: false }).code).toBe(
      "connection_failed",
    );
  });

  it("shows a server error's digest as the reference", () => {
    const crash = Object.assign(new Error("hidden"), { digest: "123456" });
    expect(failureFromThrown(crash, { online: true })).toEqual({
      ...failure("unexpected"),
      ref: "123456",
    });
  });
});
