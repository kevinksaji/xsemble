import { headerKey } from "./column-match";
import type { TemplateField } from "./fields";
import {
  cellText,
  type CellValue,
  coerceCell,
  isFileRef,
  validateValues,
  type WorksheetValues,
} from "./worksheet";

/**
 * 2.10 — carry a worksheet's values from an earlier request into a new request on the same
 * template. Fields are matched by name, ignoring case and spacing, as an Excel file's headers are.
 * A value is read as text and coerced to the new field's type, and kept only if it fits: a number
 * stays a number, "12" becomes 12 in a number field, and "abc" in a number field is dropped, as
 * is a Dropdown value that is no longer an option. File Upload values aren't copied.
 */
export function mapValuesToFields(
  values: WorksheetValues,
  from: TemplateField[],
  to: TemplateField[],
): WorksheetValues {
  const sources = new Map(from.map((f) => [headerKey(f.name), f]));
  const mapped: Record<string, CellValue> = {};
  for (const target of to) {
    const source = sources.get(headerKey(target.name));
    if (!source || source.type === "file" || target.type === "file") continue;
    const value = values[source.id];
    if (value === undefined || value === null || isFileRef(value)) continue;
    const coerced = coerceCell(target, cellText(value));
    if (
      coerced !== null &&
      validateValues(
        [target],
        { [target.id]: coerced },
        { requireFilled: false },
      ).length === 0
    )
      mapped[target.id] = coerced;
  }
  return mapped;
}
