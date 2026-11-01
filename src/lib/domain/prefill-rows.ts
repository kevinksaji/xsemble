import { matchColumns } from "./column-match";
import {
  nonBlankRows,
  type RawCell,
  rawToText,
  type SheetData,
} from "./excel-import";
import type { TemplateField } from "./fields";
import { PMC_COLUMN, repeatedNames } from "./officer";
import {
  coerceCell,
  isFileRef,
  validateValues,
  type WorksheetValues,
} from "./worksheet";

/**
 * 2.7 — one officer's pre-fill: the officer (PMC) it names and the values for their worksheet. In
 * a spreadsheet of these the first column is the PMC and every other column is a field.
 */
export type PrefillRow = { officer: string; values: WorksheetValues };

/**
 * The rows of a sheet as pre-fill rows, in file order: blank rows are dropped and blank cells stay
 * blank. `columns` says which column fills which field (see `matchColumns`, or the import
 * dialog's mapping); the officer is always read from the first (PMC) column.
 */
export function extractPrefillRows(
  fields: TemplateField[],
  sheet: SheetData,
  columns: ReadonlyMap<number, string>,
): PrefillRow[] {
  const byId = new Map(fields.map((f) => [f.id, f]));
  return nonBlankRows(sheet.rows).map((row: RawCell[]) => {
    const values: WorksheetValues = {};
    for (const [column, fieldId] of columns) {
      const field = byId.get(fieldId);
      if (field)
        values[fieldId] = coerceCell(field, rawToText(row[column] ?? null));
    }
    return { officer: rawToText(row[PMC_COLUMN] ?? null), values };
  });
}

/**
 * The problems that stop pre-fill rows being used for `fields`: a row with no PMC, an officer on
 * two rows (2.7), or a value that doesn't suit its field. The server runs this on every
 * set of rows it is sent, whoever built them. File Upload values never carry over.
 */
export function checkPrefillRows(
  fields: TemplateField[],
  rows: PrefillRow[],
): string[] {
  const problems: string[] = [];
  rows.forEach((row, i) => {
    const label = row.officer.trim() || `Row ${i + 1}`;
    if (!row.officer.trim()) problems.push(`Row ${i + 1} has no PMC`);
    for (const issue of validateValues(fields, row.values, {
      requireFilled: false,
    }))
      problems.push(`${label}: ${issue.message}`);
    if (Object.values(row.values).some(isFileRef))
      problems.push(`${label}: File Upload values can't be pre-filled`);
  });
  for (const officer of repeatedNames(rows.map((r) => r.officer)))
    problems.push(
      `"${officer}" is on more than one row. Each officer takes one row`,
    );
  return problems;
}

export type PrefillSheet = {
  rows: PrefillRow[];
  /** Why the file can't be used; empty when it can. */
  problems: string[];
  /** Headers that matched nothing, and fields with no column: worth a warning, not a refusal. */
  notes: { ignored: string[]; missing: string[] };
};

/**
 * Reads a sheet for an existing set of fields: the first column names the officer (PMC) and the
 * other headers are matched to the fields by name. A file with any problem is refused whole, since
 * skipping a row would only show up later as an officer with a blank worksheet.
 */
export function prefillFromSheet(
  fields: TemplateField[],
  sheet: SheetData,
): PrefillSheet {
  const match = matchColumns(fields, sheet.headers, { skip: [PMC_COLUMN] });
  const notes = { ignored: match.ignored, missing: match.missing };
  if (match.columns.size === 0)
    return {
      rows: [],
      problems: [
        `No column headers match this template's fields. After the PMC column, use these headers: ${fields
          .filter((f) => f.type !== "file")
          .map((f) => f.name)
          .join(", ")}`,
      ],
      notes,
    };
  const rows = extractPrefillRows(fields, sheet, match.columns);
  if (rows.length === 0)
    return { rows, problems: ["The file has no rows"], notes };
  return { rows, problems: checkPrefillRows(fields, rows), notes };
}
