import { describe, expect, it } from "vitest";

import { homeFor, type NavCounts, navItemsFor, roleLabelsFor } from "./nav";

const none: NavCounts = {
  assigned: 0,
  needsAttention: 0,
  reviewing: 0,
  awaitingReview: 0,
};
const person = { isPmo: false, isSuperAdmin: false };
const labels = (user: Parameters<typeof navItemsFor>[0], c = none) =>
  navItemsFor(user, c).map((i) => i.label);

describe("navigation by role", () => {
  it("shows a PMO the PMO screens and no empty Worksheets", () => {
    expect(labels({ ...person, isPmo: true })).toEqual([
      "Requests",
      "Templates",
      "Groups",
      "Audit",
    ]);
  });

  it("shows an officer Worksheets, with the returned count as its badge, and Reviews", () => {
    const items = navItemsFor(person, {
      ...none,
      assigned: 2,
      needsAttention: 1,
    });
    expect(items).toEqual([
      { href: "/worksheets", label: "Worksheets", badge: 1 },
      { href: "/reviews", label: "Reviews", badge: 0 },
    ]);
  });

  it("puts Reviews first for an approver, and still shows Worksheets", () => {
    expect(
      labels(person, { ...none, reviewing: 3, awaitingReview: 2 }),
    ).toEqual(["Reviews", "Worksheets"]);
  });

  it("puts Reviews first for someone who is both an officer and an approver", () => {
    expect(labels(person, { ...none, assigned: 1, reviewing: 1 })).toEqual([
      "Reviews",
      "Worksheets",
    ]);
  });

  it("combines the items for a person with several roles", () => {
    expect(
      labels(
        { ...person, isPmo: true },
        { ...none, assigned: 1, reviewing: 1 },
      ),
    ).toEqual([
      "Requests",
      "Templates",
      "Groups",
      "Reviews",
      "Worksheets",
      "Audit",
    ]);
  });

  it("always gives a regular person both Worksheets and Reviews", () => {
    expect(labels(person)).toEqual(["Worksheets", "Reviews"]);
  });

  it("gives the super admin Accounts and Audit, and Worksheets only once something is assigned", () => {
    const admin = { isPmo: false, isSuperAdmin: true };
    expect(labels(admin)).toEqual(["Accounts", "Audit"]);
    expect(labels(admin, { ...none, assigned: 1 })).toEqual([
      "Worksheets",
      "Accounts",
      "Audit",
    ]);
  });
});

describe("landing page", () => {
  it("starts a PMO at Requests and the super admin at Accounts", () => {
    expect(homeFor({ ...person, isPmo: true }, none)).toBe("/requests");
    expect(homeFor({ isPmo: false, isSuperAdmin: true }, none)).toBe(
      "/admin/accounts",
    );
  });

  it("starts anyone with worksheets to approve at Reviews, and everyone else at Worksheets", () => {
    expect(homeFor(person, { ...none, reviewing: 2 })).toBe("/reviews");
    expect(homeFor(person, { ...none, assigned: 1, reviewing: 2 })).toBe(
      "/reviews",
    );
    expect(homeFor(person, { ...none, assigned: 1 })).toBe("/worksheets");
    expect(homeFor(person, none)).toBe("/worksheets");
  });
});

describe("role labels", () => {
  it("lists flags and assignment-derived roles together", () => {
    expect(
      roleLabelsFor(
        { ...person, isPmo: true },
        { ...none, assigned: 1, reviewing: 1 },
      ),
    ).toEqual(["PMO", "Officer", "Approving Officer"]);
    expect(roleLabelsFor(person, none)).toEqual([]);
  });
});
