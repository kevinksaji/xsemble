import { describe, expect, it } from "vitest";

import { mapValuesToFields } from "./copy-rows";
import {
  dateFromDaysFromToday,
  deadlineAtFromDate,
  describeDeadline,
  isPastDeadline,
  sgtToday,
} from "./deadline";
import {
  buildFields,
  type ColumnMapping,
  detectColumns,
  suggestFieldType,
} from "./excel-import";
import {
  copyName,
  fieldRuleIssues,
  parseOptionsInput,
  type TemplateField,
  templateFieldsSchema,
} from "./fields";
import { parseGroupUpload } from "./group-upload";
import { extractPrefillRows } from "./prefill-rows";
import {
  deadlineOutcome,
  requestProgress,
  requestStatus,
  transition,
} from "./status";
import {
  coerceCell,
  hasValues,
  normalizeDateText,
  parseClipboardGrid,
  pickFieldValues,
  validateValues,
} from "./worksheet";

const f = (
  over: Partial<TemplateField> & Pick<TemplateField, "id" | "name">,
): TemplateField => ({
  type: "text",
  required: false,
  options: [],
  ...over,
});

describe("template fields (1.2 / 1.3)", () => {
  it("requires at least one field", () => {
    expect(templateFieldsSchema.safeParse([]).success).toBe(false);
  });

  it("rejects a dropdown with no options", () => {
    const r = templateFieldsSchema.safeParse([
      f({ id: "a", name: "Trend", type: "dropdown" }),
    ]);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toMatch(/needs at least one option/);
  });

  it("rejects duplicate field names case-insensitively", () => {
    const r = templateFieldsSchema.safeParse([
      f({ id: "a", name: "PMC" }),
      f({ id: "b", name: "pmc" }),
    ]);
    expect(r.success).toBe(false);
  });

  it("names the column of a blank or too-long field", () => {
    const issues = fieldRuleIssues([
      { name: "  ", type: "text", options: [] },
      { name: "x".repeat(121), type: "text", options: [] },
    ]);
    expect(issues).toEqual([
      { index: 0, key: "name", message: "Column 1 needs a name" },
      {
        index: 1,
        key: "name",
        message: "Column 2 name is too long (max 120 characters)",
      },
    ]);
  });

  it("labels issues by spreadsheet column when one is given", () => {
    const issues = fieldRuleIssues(
      [{ name: "", type: "text", options: [] }],
      () => 7,
    );
    expect(issues[0].message).toBe("Column 7 needs a name");
  });

  it("flags duplicate names after the first, and dropdown option problems", () => {
    const issues = fieldRuleIssues([
      { name: "Trend", type: "dropdown", options: [] },
      { name: " trend ", type: "text", options: [] },
      { name: "Status", type: "dropdown", options: ["Up", "up"] },
    ]);
    expect(issues).toEqual([
      {
        index: 0,
        key: "options",
        message: 'Dropdown "Trend" needs at least one option',
      },
      { index: 1, key: "name", message: 'Duplicate field name "trend"' },
      {
        index: 2,
        key: "options",
        message: 'Dropdown "Status" has duplicate options',
      },
    ]);
  });

  it("puts schema issues on the offending field and drops non-dropdown options", () => {
    const r = templateFieldsSchema.safeParse([
      f({ id: "a", name: "" }),
      f({ id: "b", name: "Notes", options: ["stale"] }),
    ]);
    expect(r.error?.issues.map((i) => [i.path, i.message])).toEqual([
      [[0, "name"], "Column 1 needs a name"],
    ]);
    const ok = templateFieldsSchema.parse([
      f({ id: "b", name: " Notes ", options: ["stale"] }),
    ]);
    expect(ok[0]).toMatchObject({ name: "Notes", options: [] });
  });

  it("parses the 'A, B, C' dropdown input and drops duplicates", () => {
    expect(parseOptionsInput(" Up, Down ,, up, Flat")).toEqual([
      "Up",
      "Down",
      "Flat",
    ]);
  });

  it("generates distinguishable copy names (1.6)", () => {
    expect(copyName("ff", ["ff"])).toBe("ff (copy)");
    expect(copyName("ff", ["ff", "ff (copy)", "FF (COPY 2)"])).toBe(
      "ff (copy 3)",
    );
  });
});

describe("worksheet values (3.2 / 3.4)", () => {
  const fields = [
    f({ id: "metric", name: "Metric", required: true }),
    f({ id: "value", name: "Q4 Value", type: "number", required: true }),
    f({
      id: "trend",
      name: "Trend",
      type: "dropdown",
      options: ["Up", "Down"],
      required: true,
    }),
    f({ id: "date", name: "Planned date", type: "date" }),
  ];

  it("coerces typed and pasted text into the stored shape", () => {
    expect(coerceCell(fields[1], "1,234.5")).toBe(1234.5);
    expect(coerceCell(fields[1], "abc")).toBe("abc");
    expect(coerceCell(fields[2], "up")).toBe("Up");
    expect(coerceCell(fields[3], "27/6/2026")).toBe("2026-06-27");
    expect(coerceCell(fields[0], "  ")).toBeNull();
  });

  it("normalises dates and rejects impossible ones", () => {
    expect(normalizeDateText("2026-02-30")).toBeNull();
    expect(normalizeDateText("1 Oct 2026")).toBe("2026-10-01");
  });

  it("enforces required fields only on submission", () => {
    const values = { metric: "Sample", value: 42, trend: null };
    expect(validateValues(fields, values, { requireFilled: false })).toEqual(
      [],
    );
    const issues = validateValues(fields, values, { requireFilled: true });
    expect(issues).toEqual([
      { fieldId: "trend", message: "Trend is required" },
    ]);
  });

  it("tells whether a worksheet has any values, and drops unknown fields", () => {
    expect(hasValues({}, fields)).toBe(false);
    expect(hasValues({ metric: "  ", value: null }, fields)).toBe(false);
    expect(hasValues({ value: 0 }, fields)).toBe(true);
    expect(pickFieldValues({ metric: "a", stale: "x" }, fields)).toEqual({
      metric: "a",
    });
  });

  it("flags type mismatches", () => {
    const issues = validateValues(
      fields,
      { value: "abc", trend: "Sideways" },
      { requireFilled: false },
    );
    expect(issues.map((i) => i.fieldId)).toEqual(["value", "trend"]);
  });

  it("parses a block pasted from Excel, including quoted cells", () => {
    expect(parseClipboardGrid('a\tb\r\n"multi\nline"\t"say ""hi"""\n')).toEqual(
      [
        ["a", "b"],
        ["multi\nline", 'say "hi"'],
      ],
    );
  });
});

describe("workflow status model", () => {
  it("follows submit → return → resubmit → approve", () => {
    expect(transition("draft", "submit")).toEqual({
      ok: true,
      next: "submitted",
    });
    expect(transition("submitted", "return")).toEqual({
      ok: true,
      next: "returned",
    });
    expect(transition("returned", "submit")).toEqual({
      ok: true,
      next: "resubmitted",
    });
    expect(transition("resubmitted", "approve")).toEqual({
      ok: true,
      next: "approved",
    });
    expect(transition("approved", "submit").ok).toBe(false);
    expect(transition("draft", "approve").ok).toBe(false);
  });

  it("applies the deadline rules (5.1)", () => {
    expect(deadlineOutcome("submitted", false)).toBe("auto_approved");
    expect(deadlineOutcome("resubmitted", true)).toBe("auto_approved");
    expect(deadlineOutcome("draft", true)).toBe("auto_approved");
    expect(deadlineOutcome("returned", true)).toBe("auto_approved");
    expect(deadlineOutcome("draft", false)).toBe("not_submitted");
    expect(deadlineOutcome("returned", false)).toBe("not_submitted");
    expect(deadlineOutcome("approved", true)).toBe("approved");
  });

  it("derives request status and progress", () => {
    expect(requestStatus(["approved", "auto_approved"], true)).toBe(
      "completed",
    );
    expect(requestStatus(["approved", "draft"], false)).toBe("in_progress");
    expect(requestStatus(["approved", "not_submitted"], true)).toBe("overdue");
    expect(
      requestProgress(["approved", "submitted", "draft", "returned"]),
    ).toEqual({
      total: 4,
      approved: 1,
      submitted: 2,
    });
  });
});

describe("deadlines (2.1 — 23:59 SGT)", () => {
  it("closes at 23:59 SGT on the deadline date", () => {
    expect(deadlineAtFromDate("2026-10-29").toISOString()).toBe(
      "2026-10-29T15:59:59.999Z",
    );
  });

  it("computes 'today' and 'days from today' in SGT", () => {
    const lateUtcEvening = new Date("2026-10-16T17:00:00Z"); // 1am on the 17th in SGT
    expect(sgtToday(lateUtcEvening)).toBe("2026-10-17");
    expect(dateFromDaysFromToday(14, lateUtcEvening)).toBe("2026-10-31");
  });

  it("describes deadlines as a plain date", () => {
    const now = new Date("2026-10-15T02:00:00Z");
    expect(
      describeDeadline("2026-10-29", deadlineAtFromDate("2026-10-29"), now),
    ).toEqual({ label: "Due 29 Oct 2026", overdue: false });
    // Today still reads as a date, and stays open until 23:59 SGT.
    expect(
      describeDeadline("2026-10-15", deadlineAtFromDate("2026-10-15"), now)
        .label,
    ).toBe("Due 15 Oct 2026");
    expect(
      describeDeadline("2026-10-10", deadlineAtFromDate("2026-10-10"), now),
    ).toEqual({ label: "Closed 10 Oct 2026", overdue: true });
    expect(isPastDeadline(deadlineAtFromDate("2026-10-14"), now)).toBe(true);
  });
});

describe("Excel import (2.6 / 2.7)", () => {
  const sheet = {
    headers: [
      "Project",
      "Metric",
      "Q4 Value",
      "Trend",
      null,
      "Metric",
      "#REF!",
    ],
    rows: [
      ["HR Portal 2", "Sample", 42, "Up", null, "x", null],
      [null, null, null, null, null, null, null],
      ["Border Ops Radar", "Uptime", "99.5", "Down", null, null, null],
      ["Payroll", "Latency", 12, "Up", null, null, null],
      ["Unknown project", null, 3, "Up", null, null, null],
    ],
  };

  it("detects columns in Excel order and flags blank, duplicate and unsupported headers", () => {
    const cols = detectColumns(sheet);
    expect(cols.map((c) => c.header)).toEqual([
      "Project",
      "Metric",
      "Q4 Value",
      "Trend",
      "",
      "Metric",
      "#REF!",
    ]);
    expect(cols[4].issues).toContain("blank");
    expect(cols[1].issues).toContain("duplicate");
    expect(cols[6].issues).toContain("unsupported");
    expect(cols[2].suggestedType).toBe("number");
  });

  it("suggests dropdowns for small repeated value sets", () => {
    expect(suggestFieldType(["Up", "Down", "Up", "Up"])).toEqual({
      type: "dropdown",
      options: ["Up", "Down"],
    });
    expect(suggestFieldType(["a", "b", "c"]).type).toBe("text");
    expect(suggestFieldType([new Date(), "2026-01-02"]).type).toBe("date");
  });

  it("builds fields from the columns after the project column, and rows from them", () => {
    const mappings: ColumnMapping[] = detectColumns(sheet).map((c) => ({
      index: c.index,
      include: c.index <= 3, // the project column is offered but never becomes a field
      name: c.header,
      type: c.suggestedType,
      required: false,
      options: c.suggestedOptions,
    }));
    const plan = buildFields(mappings);
    expect(plan.fields.map((x) => x.name)).toEqual([
      "Metric",
      "Q4 Value",
      "Trend",
    ]);
    expect([...plan.columns.keys()]).toEqual([1, 2, 3]);

    // The first column names each row's project; blank rows are dropped, blank cells stay blank.
    const rows = extractPrefillRows(plan.fields, sheet, plan.columns);
    expect(rows.map((r) => r.project)).toEqual([
      "HR Portal 2",
      "Border Ops Radar",
      "Payroll",
      "Unknown project",
    ]);
    const [metric, value] = plan.fields;
    expect(rows[1].values[value.id]).toBe(99.5);
    expect(rows[3].values[metric.id]).toBeNull();
  });
});

describe("group upload (2.3)", () => {
  const headers = [
    "Name",
    "Email",
    "Department",
    "Project",
    "Approver",
    "Approver Email",
  ];
  const chen = ["Director Chen", "chen@example.gov.sg"];

  it("reads the columns, with an approver and both emails for every project", () => {
    const { members, errors } = parseGroupUpload(headers, [
      ["Sarah Tan", "sarah@example.gov.sg", "HR", "HR Portal 2", ...chen],
      ["Rahim Osman", "rahim@example.gov.sg", "HR", "Payroll", ...chen],
    ]);
    expect(errors).toEqual([]);
    expect(
      members.map((m) => [
        m.name,
        m.email,
        m.project,
        m.approver,
        m.approverEmail,
      ]),
    ).toEqual([
      ["Sarah Tan", "sarah@example.gov.sg", "HR Portal 2", ...chen],
      ["Rahim Osman", "rahim@example.gov.sg", "Payroll", ...chen],
    ]);
    expect(members[0]).toMatchObject({ department: "HR" });
  });

  it("reports blank names, projects, approvers and emails, bad emails and self-approval", () => {
    const e = "bryan@example.gov.sg";
    const { members, errors } = parseGroupUpload(headers, [
      ["", e, null, "X", ...chen],
      ["Bryan Koh", e, null, "", ...chen],
      ["Bryan Koh", e, null, "NGVTSS", "", ""],
      ["Bryan Koh", "not-an-email", null, "NGVTSS", ...chen],
      ["Bryan Koh", "", null, "NGVTSS", ...chen],
      ["Bryan Koh", e, null, "NGVTSS", "Director Chen", ""],
      ["Bryan Koh", e, null, "NGVTSS", "Bryan K.", " BRYAN@example.gov.sg"],
    ]);
    expect(members).toEqual([]);
    expect(errors).toEqual([
      "Row 2: Name is blank",
      "Row 3: Project is blank for Bryan Koh",
      "Row 4: Approver is blank for NGVTSS",
      'Row 5: "not-an-email" is not a valid email',
      "Row 6: Email is blank for Bryan Koh",
      "Row 7: Email is blank for Director Chen",
      "Row 8: Bryan Koh can't be their own approver for NGVTSS",
    ]);
  });

  it("lets each project appear once, whoever the officer is", () => {
    const { members, errors } = parseGroupUpload(headers, [
      ["Sarah Tan", "sarah@example.gov.sg", null, "HR Portal 2", ...chen],
      ["Rahim Osman", "rahim@example.gov.sg", null, "  hr portal 2 ", ...chen],
    ]);
    expect(members.map((m) => m.name)).toEqual(["Sarah Tan"]);
    expect(errors).toEqual([
      "Row 3: hr portal 2 is already assigned (row 2). Each project has one officer",
    ]);
  });

  it("requires the Name, Email, Project, Approver and Approver Email columns", () => {
    expect(parseGroupUpload(["Person"], [["x"]]).errors).toEqual([
      'Missing a "Name" column',
      'Missing an "Email" column',
      'Missing a "Project" column',
      'Missing an "Approver" column',
      'Missing an "Approver Email" column',
    ]);
  });
});

describe("mapValuesToFields (2.10)", () => {
  const f = (
    id: string,
    name: string,
    type: TemplateField["type"],
    options: string[] = [],
  ): TemplateField => ({ id, name, type, required: false, options });
  const from = [
    f("a", "Project Title", "text"),
    f("b", "Budget", "number"),
    f("c", "Status", "dropdown", ["Open", "Closed"]),
    f("d", "Evidence", "file"),
  ];

  it("carries a value over to the field with the same name, ignoring case and spacing", () => {
    const to = [
      f("x", "project  title", "text"),
      f("y", "BUDGET", "number"),
      f("z", "Status", "dropdown", ["Open", "Closed"]),
    ];
    expect(
      mapValuesToFields({ a: "HR Portal", b: 120, c: "Open" }, from, to),
    ).toEqual({ x: "HR Portal", y: 120, z: "Open" });
  });

  it("matches by name alone: a renamed field is a new one, and ids don't matter", () => {
    expect(
      mapValuesToFields({ b: 120 }, from, [f("b", "Cost", "number")]),
    ).toEqual({});
    expect(
      mapValuesToFields({ b: 120 }, from, [f("z", "Budget", "number")]),
    ).toEqual({ z: 120 });
  });

  it("converts to the new type when the value fits, and drops it when it doesn't", () => {
    expect(
      mapValuesToFields({ b: 120, a: "12" }, from, [
        f("p", "Budget", "text"),
        f("q", "Project Title", "number"),
      ]),
    ).toEqual({ p: "120", q: 12 });
    expect(
      mapValuesToFields({ a: "HR" }, from, [f("q", "Project Title", "number")]),
    ).toEqual({});
  });

  it("skips file, removed and new fields", () => {
    const to = [
      f("d", "Evidence", "file"),
      f("n", "Notes", "text"), // new
    ];
    expect(
      mapValuesToFields({ b: 5, d: { fileId: "f", name: "x" } }, from, to),
    ).toEqual({});
  });

  it("keeps a dropdown value that is still an option, in its new spelling, and drops others", () => {
    const to = [f("c", "Status", "dropdown", ["open", "Archived"])];
    expect(mapValuesToFields({ c: "Open" }, from, to)).toEqual({ c: "open" });
    expect(mapValuesToFields({ c: "Closed" }, from, to)).toEqual({});
  });
});
