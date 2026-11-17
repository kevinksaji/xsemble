import { type RawCell, rawToText } from "./excel-import";
import type { TemplateField } from "./fields";
import { lookAlikeText } from "./officer";

/**
 * A header compared ignoring case and spacing, so " q4   VALUE " is "Q4 Value", and ignoring
 * look-alike characters (`lookAlikeText`), as officers' names are.
 */
export function headerKey(header: string): string {
  return lookAlikeText(header).trim().replace(/\s+/g, " ").toLowerCase();
}

export type ColumnMatch = {
  /** Column index → the field it fills. */
  columns: Map<number, string>;
  /** Headers that matched a field. */
  matched: string[];
  /** Headers that matched nothing, or repeated a header that already matched. */
  ignored: string[];
  /** Fields with no column (their values stay blank). */
  missing: string[];
};

/**
 * Matches a sheet's headers to a template's fields by name (ignoring case and spacing). Columns in
 * `skip` (such as the PMC column naming the officer) are left out of the result altogether.
 */
export function matchColumns(
  fields: TemplateField[],
  headers: RawCell[],
  { skip = [] }: { skip?: readonly number[] } = {},
): ColumnMatch {
  const byName = new Map(fields.map((f) => [headerKey(f.name), f]));
  const columns = new Map<number, string>();
  const claimed = new Set<string>();
  const matched: string[] = [];
  const ignored: string[] = [];
  headers.forEach((raw, index) => {
    if (skip.includes(index)) return;
    const header = rawToText(raw);
    if (!header) return;
    const field = byName.get(headerKey(header));
    if (field && !claimed.has(field.id)) {
      claimed.add(field.id);
      columns.set(index, field.id);
      matched.push(header);
    } else ignored.push(header);
  });
  const missing = fields.filter((f) => !claimed.has(f.id)).map((f) => f.name);
  return { columns, matched, ignored, missing };
}
