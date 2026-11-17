import { isNumericType, type TemplateField } from "@/lib/domain/fields";
import { PMC_HEADER } from "@/lib/domain/officer";
import type { CellValue, WorksheetValues } from "@/lib/domain/worksheet";

import type { XlsxCell, XlsxColumn } from "./spreadsheet";

/** One Master Worksheet line: an approved worksheet's officer, project and values. */
export type MasterRowInput = {
  officerName: string;
  /** Null for a draft auto-approved at the deadline before its officer named the project. */
  project: string | null;
  values: WorksheetValues;
};

/** 1.3 Currency — how a Currency column shows in the downloaded file: "$1,234.50", "-$5.00". */
export const CURRENCY_NUM_FMT = '"$"#,##0.00;-"$"#,##0.00';

/**
 * 2.8 — Master Worksheet columns are the PMC (officer), then Project, then the template fields
 * in template order. Numbers and amounts stay numbers, so they add up in Excel.
 */
export function buildMasterSheet(
  fields: TemplateField[],
  rows: MasterRowInput[],
): { columns: XlsxColumn[]; rows: XlsxCell[][] } {
  const columns: XlsxColumn[] = [
    { header: PMC_HEADER, width: 22 },
    { header: "Project", width: 28 },
    ...fields.map((f) => ({
      header: f.name,
      ...(f.type === "currency" && { numFmt: CURRENCY_NUM_FMT }),
    })),
  ];
  const cell = (
    field: TemplateField,
    value: CellValue | undefined,
  ): XlsxCell => {
    if (value === null || value === undefined) return null;
    if (isNumericType(field.type) && typeof value === "number") return value;
    return String(value);
  };
  return {
    columns,
    rows: rows.map((r) => [
      r.officerName,
      r.project,
      ...fields.map((f) => cell(f, r.values[f.id])),
    ]),
  };
}
