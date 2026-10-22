import { describe, expect, it } from "vitest";

import { worksheetRows } from "./worksheet-rows";

const officer = (project: string) => ({ project, name: `on ${project}` });

describe("the worksheets a launch would create", () => {
  it("is one blank row per recipient when nothing pre-fills", () => {
    expect(
      worksheetRows(null, [officer("HR Portal 2"), officer("Payroll")]).map(
        (r) => [r.project, r.status, r.values],
      ),
    ).toEqual([
      ["HR Portal 2", "blank", {}],
      ["Payroll", "blank", {}],
    ]);
  });

  it("pairs source rows with recipients ignoring case and spacing, keeping file order", () => {
    const rows = worksheetRows(
      [
        { project: "payroll", values: { a: 1 } },
        { project: "HR  Portal 2", values: { a: 2 } },
      ],
      [officer("HR Portal 2"), officer("Payroll")],
    );
    expect(
      rows.map((r) => [r.project, r.recipient?.name, r.status, r.values]),
    ).toEqual([
      ["payroll", "on Payroll", "prefilled", { a: 1 }],
      ["HR  Portal 2", "on HR Portal 2", "prefilled", { a: 2 }],
    ]);
  });

  it("flags a source row with no recipient, and a recipient the source lacks", () => {
    const rows = worksheetRows(
      [
        { project: "A", values: {} },
        { project: "B", values: {} },
      ],
      [officer("B"), officer("C")],
    );
    expect(
      rows.map((r) => [r.project, r.recipient?.name ?? null, r.status]),
    ).toEqual([
      ["A", null, "no_recipient"],
      ["B", "on B", "prefilled"],
      ["C", "on C", "not_in_source"],
    ]);
  });
});
