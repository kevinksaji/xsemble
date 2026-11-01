import type { TemplateField } from "@/lib/domain/fields";
import { PMC_HEADER } from "@/lib/domain/officer";
import {
  type CellValue,
  isFileRef,
  type WorksheetValues,
} from "@/lib/domain/worksheet";

import type { XlsxCell, XlsxColumn } from "./spreadsheet";

/** One Master Worksheet line: an approved worksheet's officer, project and values. */
export type MasterRowInput = {
  officerName: string;
  /** Null for a draft auto-approved at the deadline before its officer named the project. */
  project: string | null;
  values: WorksheetValues;
};

/**
 * 2.8 — Master Worksheet columns are the PMC (officer), then Project, then the template fields
 * in template order. File Upload cells export the filename with a link.
 */
export function buildMasterSheet(
  fields: TemplateField[],
  rows: MasterRowInput[],
  appUrl: string,
): { columns: XlsxColumn[]; rows: XlsxCell[][] } {
  const base = appUrl.replace(/\/$/, "");
  const columns: XlsxColumn[] = [
    { header: PMC_HEADER, width: 22 },
    { header: "Project", width: 28 },
    ...fields.map((f) => ({ header: f.name })),
  ];
  const cell = (
    field: TemplateField,
    value: CellValue | undefined,
  ): XlsxCell => {
    if (value === null || value === undefined) return null;
    if (isFileRef(value))
      return {
        text: value.name,
        hyperlink: `${base}/api/files/${value.fileId}`,
      };
    if (field.type === "number" && typeof value === "number") return value;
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
