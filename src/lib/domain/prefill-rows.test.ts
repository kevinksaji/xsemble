import { describe, expect, it } from "vitest";

import type { TemplateField } from "./fields";
import {
  checkPrefillRows,
  extractPrefillRows,
  prefillFromSheet,
} from "./prefill-rows";

const fields: TemplateField[] = [
  { id: "a", name: "Budget", type: "number", required: true, options: [] },
  {
    id: "b",
    name: "Status",
    type: "dropdown",
    required: false,
    options: ["Open", "Closed"],
  },
  { id: "c", name: "Due", type: "date", required: false, options: [] },
];

const sheet = (headers: (string | null)[], rows: unknown[][]) =>
  ({
    headers,
    rows,
  }) as Parameters<typeof prefillFromSheet>[1];

describe("pre-fill rows from a sheet (2.7)", () => {
  it("reads the officer (PMC) from the first column and the data from matching headers", () => {
    const r = prefillFromSheet(
      fields,
      sheet(
        ["PMC", "status", "Budget", "Due"],
        [
          ["Sarah Tan", "open", "1,200", "3/11/2026"],
          [null, null, null, null],
          ["Bryan Koh", null, 50, null],
        ],
      ),
    );
    expect(r.problems).toEqual([]);
    expect(r.rows).toEqual([
      {
        officer: "Sarah Tan",
        values: { b: "Open", a: 1200, c: "2026-11-03" },
      },
      { officer: "Bryan Koh", values: { b: null, a: 50, c: null } },
    ]);
    expect(r.notes).toEqual({ ignored: [], missing: [] });
  });

  it("never treats the first column as a field, whatever its header", () => {
    const r = prefillFromSheet(
      fields,
      sheet(["Budget", "Budget"], [["Sarah Tan", 5]]),
    );
    expect(r.rows).toEqual([{ officer: "Sarah Tan", values: { a: 5 } }]);
    expect(r.notes.missing).toEqual(["Status", "Due"]);
  });

  it("refuses a file whose headers match no field, naming the headers to use", () => {
    const r = prefillFromSheet(fields, sheet(["PMC", "Foo"], [["A", 1]]));
    expect(r.rows).toEqual([]);
    expect(r.problems).toEqual([
      "No column headers match this template's fields. After the PMC column, use these headers: Budget, Status, Due",
    ]);
  });

  it("refuses an empty file", () => {
    const r = prefillFromSheet(fields, sheet(["PMC", "Budget"], []));
    expect(r.problems).toEqual(["The file has no rows"]);
  });

  it("refuses the whole file when any row is bad", () => {
    const r = prefillFromSheet(
      fields,
      sheet(
        ["PMC", "Budget", "Status"],
        [
          ["A", "abc", "Open"],
          ["B", 2, "Sideways"],
          ["", 3, null],
          ["A", 4, null],
        ],
      ),
    );
    expect(r.problems).toEqual([
      "A: Budget must be a number",
      "B: Status must be one of: Open, Closed",
      "Row 3 has no PMC",
      '"A" is on more than one row. Each officer takes one row',
    ]);
  });
});

describe("checking pre-fill rows the server was sent", () => {
  it("accepts valid rows, one per officer", () => {
    expect(
      checkPrefillRows(fields, [
        { officer: "A", values: { a: 1 } },
        { officer: "b", values: {} },
      ]),
    ).toEqual([]);
  });

  it("refuses file values, which are never pre-filled", () => {
    expect(
      checkPrefillRows(fields, [
        {
          officer: "A",
          values: { a: { fileId: crypto.randomUUID(), name: "x" } },
        },
      ]),
    ).toEqual([
      "A: Budget must be a number",
      "A: File Upload values can't be pre-filled",
    ]);
  });

  it("extracts only the columns it is given", () => {
    const rows = extractPrefillRows(
      fields,
      sheet(["P", "x", "y"], [["A", 1, 2]]),
      new Map([[2, "a"]]),
    );
    expect(rows).toEqual([{ officer: "A", values: { a: 2 } }]);
  });
});
