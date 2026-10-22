import { matchColumns } from "./column-match";
import { type RawCell, rawToText, type SheetData } from "./excel-import";
import type { TemplateField } from "./fields";
import {
  type CellValue,
  coerceCell,
  validateValues,
  type WorksheetValues,
} from "./worksheet";

export type WorksheetImport = {
  /** The first valid row's values, ready to fill the worksheet; null if none was valid. */
  values: WorksheetValues | null;
  /** Why rows (or the whole file) were skipped, e.g. `Row 4: Q4 Value must be a number`. */
  problems: string[];
  /** Spreadsheet headers that matched a worksheet field. */
  matched: string[];
  /** Spreadsheet headers that matched nothing and were ignored. */
  ignored: string[];
  /** Worksheet fields with no matching column (their values stay blank). */
  missing: string[];
};

/**
 * 6.1 — turn an uploaded sheet into the values of an Officer's worksheet. Columns are matched to
 * the frozen template fields by header name (ignoring case and spacing); File Upload fields can't
 * be imported. Values are coerced and type-checked like typed ones. A worksheet is one set of
 * values (3.2), so the first valid row fills it and the rest of the file is reported.
 * A row with an invalid value is skipped whole and reported; blank rows are dropped, blank cells
 * stay blank, and required fields are only enforced on submit.
 */
export function importWorksheetValues(
  fields: TemplateField[],
  sheet: SheetData,
): WorksheetImport {
  const importable = fields.filter((f) => f.type !== "file");
  const { columns, matched, ignored, missing } = matchColumns(
    fields,
    sheet.headers,
  );
  if (columns.size === 0)
    return {
      values: null,
      problems: [
        `No column headers match this worksheet. Use these headers in the first row: ${importable.map((f) => f.name).join(", ")}`,
      ],
      matched,
      ignored,
      missing,
    };

  const byId = new Map(fields.map((f) => [f.id, f]));
  let values: WorksheetValues | null = null;
  const problems: string[] = [];
  sheet.rows.forEach((cells: RawCell[], i) => {
    if (cells.every((c) => rawToText(c) === "")) return;
    const candidate: Record<string, CellValue> = {};
    for (const [column, fieldId] of columns)
      candidate[fieldId] = coerceCell(
        byId.get(fieldId)!,
        rawToText(cells[column] ?? null),
      );
    const issues = validateValues(fields, candidate, { requireFilled: false });
    if (issues.length > 0) {
      problems.push(`Row ${i + 2}: ${issues[0].message}`); // header is line 1
      return;
    }
    if (values) {
      if (!problems.some((p) => p.startsWith("A worksheet holds")))
        problems.push(
          "A worksheet holds one set of values; the rest of the file was not imported",
        );
      return;
    }
    values = candidate;
  });
  return { values, problems, matched, ignored, missing };
}
