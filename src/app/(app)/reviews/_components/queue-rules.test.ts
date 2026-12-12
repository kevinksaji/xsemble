import { describe, expect, it } from "vitest";

import type { InboxRow } from "@/data/worksheets";
import type { SubmissionStatus } from "@/lib/domain/review";

import {
  isAwaitingMe,
  isWithOfficer,
  isWithOtherLevels,
  matchesSearch,
  matchesStatus,
  nextLevelOf,
  queueStatus,
  requestCards,
  requestProgress,
  STATUS_BUCKETS,
  timeLeft,
} from "./queue-rules";

type Row = InboxRow & { groupName: string | null };

function row(
  status: SubmissionStatus,
  currentLevel: number | null,
  more: Partial<Row> = {},
): Row {
  const reviewRound = status === "draft" ? 0 : 1;
  return {
    id: "s1",
    requestName: "Dec 2026 collation",
    requestRef: "req_dec",
    groupName: "CNPMC PMG Projects",
    templateName: "Quarterly update",
    project: "xSemble",
    department: null,
    status,
    currentLevel,
    reviewRound,
    approvalLevels: [{ name: "Head" }, { name: "DD" }],
    deadlineDate: "2026-12-31",
    deadlineAt: new Date("2026-12-31T15:59:59.999Z"),
    lastSubmittedAt: null,
    officerName: "Kevin",
    unreadRemarks: 0,
    chain: [],
    review: { status, currentLevel, round: reviewRound },
    myLevel: 1,
    deadlinePassed: false,
    daysLeft: 10,
    ...more,
  };
}

describe("review queue buckets (4.1)", () => {
  const atMe = row("in_review", 1);
  const atHead = row("in_review", 0);
  const draft = row("draft", null);
  const returned = row("returned", 0);
  const approved = row("approved", null);
  const all = [atMe, atHead, draft, returned, approved];

  it("puts each worksheet in one bucket, from the viewer's level", () => {
    expect(all.map(isAwaitingMe)).toEqual([true, false, false, false, false]);
    expect(all.map(isWithOtherLevels)).toEqual([
      false,
      true,
      false,
      false,
      false,
    ]);
    expect(all.map(isWithOfficer)).toEqual([false, false, true, true, false]);
  });

  it("filters by the Status buckets, all of them matching everything", () => {
    const matching = Object.fromEntries(
      STATUS_BUCKETS.map((b) => [
        b,
        all.filter((i) => matchesStatus(i, b)).length,
      ]),
    );
    expect(matching).toEqual({
      all: 5,
      mine: 1,
      others: 1,
      officer: 2,
      approved: 1,
    });
  });

  it("leaves nothing for the viewer to decide once the deadline has passed", () => {
    expect(isAwaitingMe(row("in_review", 1, { deadlinePassed: true }))).toBe(
      false,
    );
  });
});

describe("review queue cards (4.1)", () => {
  const dec = { requestRef: "req_dec", requestName: "Dec 2026 collation" };
  const jan = {
    requestRef: "req_jan",
    requestName: "Jan 2027 collation",
    deadlineAt: new Date("2027-01-31T15:59:59.999Z"),
  };
  const nov = {
    requestRef: "req_nov",
    requestName: "Nov 2026 collation",
    deadlineAt: new Date("2026-11-30T15:59:59.999Z"),
    deadlinePassed: true,
  };
  const oct = {
    requestRef: "req_oct",
    requestName: "Oct 2026 collation",
    deadlineAt: new Date("2026-10-31T15:59:59.999Z"),
    deadlinePassed: true,
  };

  it("makes one card per request: active soonest first, then past newest first", () => {
    const cards = requestCards([
      row("in_review", 1, { ...oct, id: "a" }),
      row("in_review", 1, { ...jan, id: "b" }),
      row("in_review", 1, { ...nov, id: "c" }),
      row("in_review", 1, { ...dec, id: "d" }),
      row("draft", null, { ...dec, id: "e" }),
    ]);
    expect(cards.map((c) => [c.name, c.past, c.rows.map((r) => r.id)])).toEqual(
      [
        ["Dec 2026 collation", false, ["d", "e"]],
        ["Jan 2027 collation", false, ["b"]],
        ["Nov 2026 collation", true, ["c"]],
        ["Oct 2026 collation", true, ["a"]],
      ],
    );
    expect(cards[0]).toMatchObject({
      ref: "req_dec",
      groupName: "CNPMC PMG Projects",
      daysLeft: 10,
    });
  });

  it("keeps two requests with one name apart, by ref", () => {
    const cards = requestCards([
      row("in_review", 1, { id: "a" }),
      row("in_review", 1, { id: "b", requestRef: "req_other" }),
    ]);
    expect(cards.map((c) => [c.name, c.ref])).toEqual([
      ["Dec 2026 collation", "req_dec"],
      ["Dec 2026 collation", "req_other"],
    ]);
  });

  it("counts the fully approved worksheets, auto-approved included", () => {
    expect(
      requestProgress([
        row("approved", null),
        row("auto_approved", null),
        row("in_review", 0),
        row("draft", null),
      ]),
    ).toEqual({ approved: 2, total: 4 });
  });

  it("says how long is left before the deadline", () => {
    expect([12, 1, 0].map(timeLeft)).toEqual([
      "12 days left",
      "1 day left",
      "Due today",
    ]);
  });
});

describe("review queue status (4.5)", () => {
  it("says where each worksheet is from the approver's side", () => {
    const cases: [Row, string, string][] = [
      [row("in_review", 1), "Awaiting you", "warning"],
      [row("in_review", 0), "With Head", "neutral"],
      [row("draft", null), "With officer", "neutral"],
      [row("returned", 1), "With officer", "neutral"],
      [row("approved", null), "Approved by all", "success"],
      [row("auto_approved", null), "Auto-approved", "success"],
      [row("not_submitted", null), "Not submitted", "danger"],
    ];
    for (const [r, label, tone] of cases)
      expect(queueStatus(r)).toEqual({ label, tone });
  });
});

describe("searching the review list (4.1)", () => {
  const kevin = row("in_review", 1, { department: "Digital Office" });

  it("matches the request, officer, project, department or group, ignoring case", () => {
    for (const query of ["dec 2026", "KEVIN", "xsem", "digital", "pmg"])
      expect(matchesSearch(kevin, query)).toBe(true);
    expect(matchesSearch(kevin, "ClearGo")).toBe(false);
  });

  it("matches everything when empty, and skips what is not set", () => {
    expect(matchesSearch(kevin, "  ")).toBe(true);
    const bare = row("draft", null, { project: null, groupName: null });
    expect(matchesSearch(bare, "not set")).toBe(false);
  });
});

describe("where approving sends a worksheet (4.4)", () => {
  it("names the next level, or none after the last", () => {
    expect(nextLevelOf(row("in_review", 0, { myLevel: 0 }))).toBe("DD");
    expect(nextLevelOf(row("in_review", 1, { myLevel: 1 }))).toBeNull();
    expect(nextLevelOf(row("in_review", 0, { myLevel: null }))).toBeNull();
  });
});
