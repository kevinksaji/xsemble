import { describe, expect, it } from "vitest";

import { headerKey, matchColumns } from "./column-match";
import type { TemplateField } from "./fields";

const field = (id: string, name: string, type: TemplateField["type"]) =>
  ({ id, name, type, required: false, options: [] }) satisfies TemplateField;
const fields = [
  field("a", "Budget", "number"),
  field("b", "Status", "text"),
  field("c", "Evidence", "file"),
];

describe("matching headers to fields", () => {
  it("compares ignoring case and spacing", () => {
    expect(headerKey("  q4   VALUE ")).toBe("q4 value");
  });

  it("matches by name in any order and reports ignored and missing", () => {
    const m = matchColumns(fields, ["status", "Notes", " BUDGET "]);
    expect([...m.columns]).toEqual([
      [0, "b"],
      [2, "a"],
    ]);
    expect(m.matched).toEqual(["status", "BUDGET"]);
    expect(m.ignored).toEqual(["Notes"]);
    expect(m.missing).toEqual([]);
  });

  it("never matches File Upload fields, and doesn't expect a column for them", () => {
    const m = matchColumns(fields, ["Evidence", "Budget"]);
    expect([...m.columns.values()]).toEqual(["a"]);
    expect(m.ignored).toEqual(["Evidence"]);
    expect(m.missing).toEqual(["Status"]);
  });

  it("uses the first of two headers for a field and ignores the repeat", () => {
    const m = matchColumns(fields, ["Budget", "budget"]);
    expect([...m.columns]).toEqual([[0, "a"]]);
    expect(m.ignored).toEqual(["budget"]);
  });

  it("leaves skipped columns out of the result altogether", () => {
    const m = matchColumns(fields, ["Budget", "Status"], { skip: [0] });
    expect([...m.columns]).toEqual([[1, "b"]]);
    expect(m.matched).toEqual(["Status"]);
    expect(m.ignored).toEqual([]);
    expect(m.missing).toEqual(["Budget"]);
  });

  it("skips blank headers", () => {
    const m = matchColumns(fields, [null, "", "Status"]);
    expect(m.ignored).toEqual([]);
    expect([...m.columns]).toEqual([[2, "b"]]);
  });
});
