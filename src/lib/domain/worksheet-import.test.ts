import { describe, expect, it } from "vitest";

import type { SheetData } from "./excel-import";
import type { TemplateField } from "./fields";
import { validateValues } from "./worksheet";
import { importWorksheetValues } from "./worksheet-import";

const fields: TemplateField[] = [
  { id: "metric", name: "Metric", type: "text", required: true, options: [] },
  {
    id: "value",
    name: "Q4 Value",
    type: "number",
    required: true,
    options: [],
  },
  {
    id: "trend",
    name: "Trend",
    type: "dropdown",
    required: true,
    options: ["Up", "Flat", "Down"],
  },
  { id: "due", name: "Due", type: "date", required: false, options: [] },
  { id: "paper", name: "Paper", type: "file", required: false, options: [] },
];

const sheet = (headers: SheetData["headers"], rows: SheetData["rows"]) => ({
  headers,
  rows,
});

describe("Officer Excel import (6.1)", () => {
  it("matches headers to fields ignoring case and spacing, in any column order", () => {
    const r = importWorksheetValues(
      fields,
      sheet(["  q4   VALUE ", "metric", "Trend"], [[99.5, "Uptime", "up"]]),
    );
    expect(r.problems).toEqual([]);
    expect(r.matched).toEqual(["q4   VALUE", "metric", "Trend"]);
    expect(r.values).toEqual({
      value: 99.5,
      metric: "Uptime",
      trend: "Up", // dropdown matched case-insensitively to the canonical option
    });
  });

  it("coerces numbers with thousands separators and dates in SG formats", () => {
    expect(
      importWorksheetValues(
        fields,
        sheet(["Metric", "Q4 Value", "Due"], [["a", "1,840", "3/11/2026"]]),
      ).values,
    ).toEqual({ metric: "a", value: 1840, due: "2026-11-03" });
    expect(
      importWorksheetValues(
        fields,
        sheet(["Metric", "Due"], [["b", new Date("2026-12-15T00:00:00")]]),
      ).values?.due,
    ).toBe("2026-12-15");
  });

  it("skips a row with an invalid value, reports its file line, and uses the next valid row", () => {
    const r = importWorksheetValues(
      fields,
      sheet(
        ["Metric", "Q4 Value", "Trend"],
        [
          ["bad number", "abc", "Up"], // file line 2
          ["bad option", 2, "Sideways"], // file line 3
          ["ok", 3, "Down"],
        ],
      ),
    );
    expect(r.values?.metric).toBe("ok");
    expect(r.problems).toEqual([
      "Row 2: Q4 Value must be a number",
      "Row 3: Trend must be one of: Up, Flat, Down",
    ]);
  });

  it("fills the worksheet from the first valid row and reports the rest of the file", () => {
    const r = importWorksheetValues(
      fields,
      sheet(
        ["Metric", "Q4 Value", "Trend"],
        [
          ["first", 1, "Up"],
          ["second", 2, "Down"],
          ["third", 3, "Flat"],
        ],
      ),
    );
    expect(r.values?.metric).toBe("first");
    expect(r.problems).toEqual([
      "A worksheet holds one set of values; the rest of the file was not imported",
    ]);
  });

  it("drops blank rows, keeps blank cells, and leaves required checks for submit", () => {
    const r = importWorksheetValues(
      fields,
      sheet(
        ["Metric", "Q4 Value", "Trend"],
        [
          [null, null, null],
          ["", "  ", ""],
          ["only metric", null, null],
        ],
      ),
    );
    expect(r.problems).toEqual([]);
    expect(r.values).toEqual({
      metric: "only metric",
      value: null,
      trend: null,
    });
    // Imported values are still subject to the normal submit-time required check.
    const submitIssues = validateValues(fields, r.values!, {
      requireFilled: true,
    });
    expect(submitIssues.map((i) => i.message)).toContain(
      "Q4 Value is required",
    );
  });

  it("imports nothing from an empty file", () => {
    const r = importWorksheetValues(fields, sheet(["Metric"], [[null], [""]]));
    expect(r.values).toBeNull();
    expect(r.problems).toEqual([]);
  });

  it("reports ignored columns and fields with no column; File Upload is never imported", () => {
    const r = importWorksheetValues(
      fields,
      sheet(["Metric", "Notes", "Paper"], [["x", "n", "file.pdf"]]),
    );
    expect(r.matched).toEqual(["Metric"]);
    expect(r.ignored).toEqual(["Notes", "Paper"]);
    expect(r.missing).toEqual(["Q4 Value", "Trend", "Due"]);
    expect(r.values).toEqual({ metric: "x" });
  });

  it("uses the first of two matching headers and ignores the duplicate", () => {
    const r = importWorksheetValues(
      fields,
      sheet(["Metric", "metric"], [["first", "second"]]),
    );
    expect(r.values?.metric).toBe("first");
    expect(r.ignored).toEqual(["metric"]);
  });

  it("imports nothing, and says which headers to use, when no header matches", () => {
    const r = importWorksheetValues(
      fields,
      sheet(["Foo", "Bar"], [["a", "b"]]),
    );
    expect(r.values).toBeNull();
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toContain("Metric, Q4 Value, Trend, Due");
    expect(r.problems[0]).not.toContain("Paper");
  });
});
