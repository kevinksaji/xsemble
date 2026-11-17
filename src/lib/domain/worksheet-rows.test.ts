import { describe, expect, it } from "vitest";

import { worksheetRows } from "./worksheet-rows";

const officer = (name: string) => ({ id: `id-${name}`, name });

describe("the worksheets a launch would create", () => {
  it("is one blank row per recipient when nothing pre-fills", () => {
    expect(
      worksheetRows(null, [officer("Sarah Tan"), officer("Bryan Koh")]).map(
        (r) => [r.officer, r.status, r.values],
      ),
    ).toEqual([
      ["Sarah Tan", "blank", {}],
      ["Bryan Koh", "blank", {}],
    ]);
  });

  it("shows the source's own rows before any recipients are chosen", () => {
    expect(
      worksheetRows(
        [
          { officer: "Sarah Tan", values: { a: 1 } },
          { officer: "Bryan Koh", values: {} },
        ],
        null,
      ).map((r) => [r.officer, r.status, r.recipient, r.values]),
    ).toEqual([
      ["Sarah Tan", "source", null, { a: 1 }],
      ["Bryan Koh", "source", null, {}],
    ]);
    expect(worksheetRows(null, null)).toEqual([]);
  });

  it("pairs source rows with recipients ignoring case and spacing, keeping file order", () => {
    const rows = worksheetRows(
      [
        { officer: "bryan koh", values: { a: 1 } },
        { officer: "Sarah  Tan", values: { a: 2 } },
      ],
      [officer("Sarah Tan"), officer("Bryan Koh")],
    );
    expect(
      rows.map((r) => [r.officer, r.recipient?.id, r.status, r.values]),
    ).toEqual([
      ["Bryan Koh", "id-Bryan Koh", "prefilled", { a: 1 }],
      ["Sarah Tan", "id-Sarah Tan", "prefilled", { a: 2 }],
    ]);
  });

  it("flags a source row with no recipient, and a recipient the source lacks", () => {
    const rows = worksheetRows(
      [
        { officer: "A", values: {} },
        { officer: "B", values: {} },
      ],
      [officer("B"), officer("C")],
    );
    expect(
      rows.map((r) => [r.officer, r.recipient?.id ?? null, r.status]),
    ).toEqual([
      ["A", null, "no_recipient"],
      ["B", "id-B", "prefilled"],
      ["C", "id-C", "not_in_source"],
    ]);
  });
});
