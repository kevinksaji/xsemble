import { describe, expect, it } from "vitest";

import type { InboxRow } from "@/data/worksheets";
import type { SubmissionStatus } from "@/lib/domain/review";

import {
  approvalDetail,
  groupSummary,
  isAwaitingMe,
  isPastRequest,
  isWithOfficer,
  isWithOtherLevels,
  queueStatus,
  requestGroup,
} from "./queue-rules";

function row(
  status: SubmissionStatus,
  currentLevel: number | null,
  more: Partial<InboxRow> = {},
): InboxRow {
  const reviewRound = status === "draft" ? 0 : 1;
  return {
    id: "s1",
    requestName: "Dec 2026 collation request",
    requestRef: "req_dec",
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
    submitted: reviewRound > 0,
    deadlinePassed: false,
    daysLeft: 10,
    ...more,
  };
}

describe("review queue rules (4.1)", () => {
  it("puts each worksheet in one bucket, from the viewer's level", () => {
    const atMe = row("in_review", 1);
    const atHead = row("in_review", 0);
    const draft = row("draft", null);
    const returned = row("returned", 0);
    expect([atMe, atHead, draft, returned].map(isAwaitingMe)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect([atMe, atHead, draft, returned].map(isWithOtherLevels)).toEqual([
      false,
      true,
      false,
      false,
    ]);
    expect([atMe, atHead, draft, returned].map(isWithOfficer)).toEqual([
      false,
      false,
      true,
      true,
    ]);
  });

  it("splits active and past requests at the deadline", () => {
    expect(isPastRequest(row("in_review", 1))).toBe(false);
    const past = row("auto_approved", null, { deadlinePassed: true });
    expect(isPastRequest(past)).toBe(true);
    // Past the deadline, nothing is the viewer's to decide.
    expect(isAwaitingMe(row("in_review", 1, { deadlinePassed: true }))).toBe(
      false,
    );
  });

  it("groups by request ref, so two requests with one name stay apart", () => {
    const dec = requestGroup(row("in_review", 1));
    const other = requestGroup(row("in_review", 1, { requestRef: "req_x" }));
    expect(dec).toEqual({
      key: "req_dec",
      label: "Dec 2026 collation request",
    });
    expect(other.key).not.toBe(dec.key);
    expect(other.label).toBe(dec.label);
  });

  it("sums up a request's worksheets and those awaiting the viewer", () => {
    expect(groupSummary([row("in_review", 1)])).toBe(
      "1 worksheet, 1 awaiting you",
    );
    expect(groupSummary([row("in_review", 0), row("draft", null)])).toBe(
      "2 worksheets",
    );
  });
});

describe("review queue wording (4.1, 4.5)", () => {
  const chain = [
    { level: 0, personId: "p0", name: "Head Lim", approvedAt: new Date() },
    {
      level: 1,
      personId: "p1",
      name: "Deputy Director Faisal",
      approvedAt: null,
    },
  ];

  it("says where each worksheet is from the approver's side, once", () => {
    const cases: [InboxRow, string, string][] = [
      [
        row("in_review", 1, { chain }),
        "Awaiting you",
        "2 of 2, Deputy Director Faisal",
      ],
      [
        row("in_review", 0, { myLevel: 1, chain }),
        "With Head",
        "1 of 2, Head Lim",
      ],
      [row("draft", null), "With officer", "Not submitted yet"],
      [row("returned", 1), "With officer", "Returned by DD"],
      [row("approved", null), "Approved", "All 2 levels"],
      [
        row("auto_approved", null, { chain }),
        "Auto-approved",
        "1 of 2 levels approved",
      ],
      [row("not_submitted", null), "Not submitted", "Never submitted"],
    ];
    for (const [r, status, detail] of cases) {
      expect(queueStatus(r).label).toBe(status);
      expect(approvalDetail(r)).toBe(detail);
    }
  });
});
