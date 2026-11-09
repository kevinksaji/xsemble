import { isValid, parseISO } from "date-fns";
import { z } from "zod";

import type { TemplateField } from "./fields";

const fileRefSchema = z.object({
  fileId: z.uuid(),
  name: z.string().min(1).max(255),
});
export type FileRef = z.infer<typeof fileRefSchema>;

export const cellValueSchema = z.union([
  z.string().max(10_000),
  z.number(),
  fileRefSchema,
  z.null(),
]);
export type CellValue = z.infer<typeof cellValueSchema>;

/**
 * 3.2 — a worksheet is one officer's single set of values: one entry per template field,
 * keyed by field id. (A launch's pre-fill has many rows; those are `PrefillRow`s, one per
 * officer.)
 */
export const worksheetValuesSchema = z.record(z.string(), cellValueSchema);
export type WorksheetValues = z.infer<typeof worksheetValuesSchema>;

export function isFileRef(value: unknown): value is FileRef {
  return typeof value === "object" && value !== null && "fileId" in value;
}

export function isBlank(value: CellValue | undefined): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "")
  );
}

/** 3.2 — "has values" means at least one template field is filled in. */
export function hasValues(
  values: WorksheetValues,
  fields: TemplateField[],
): boolean {
  return fields.some((f) => !isBlank(values[f.id]));
}

/** The values for fields the template has, dropping anything stale or unknown. */
export function pickFieldValues(
  values: WorksheetValues,
  fields: TemplateField[],
): WorksheetValues {
  return Object.fromEntries(
    fields.flatMap((f) => (f.id in values ? [[f.id, values[f.id]]] : [])),
  );
}

/** Plain-text rendering of a cell (grid display, search, export fallbacks). */
export function cellText(value: CellValue | undefined): string {
  if (value === null || value === undefined) return "";
  if (isFileRef(value)) return value.name;
  return String(value);
}

/**
 * Coerce raw text (typed, pasted from Excel, or imported) into the stored shape for a field.
 * Never throws: values that don't fit are kept as text so validation can flag them.
 */
export function coerceCell(field: TemplateField, raw: string): CellValue {
  const text = raw.trim();
  if (text === "") return null;
  switch (field.type) {
    case "number": {
      const n = Number(text.replace(/,/g, ""));
      return Number.isFinite(n) ? n : text;
    }
    case "date":
      return normalizeDateText(text) ?? text;
    case "dropdown": {
      const match = field.options.find(
        (o) => o.toLowerCase() === text.toLowerCase(),
      );
      return match ?? text;
    }
    case "file":
      return null;
    default:
      return raw;
  }
}

/** Accepts yyyy-MM-dd, d/M/yyyy (SG convention) or d MMM yyyy; returns yyyy-MM-dd. */
export function normalizeDateText(text: string): string | null {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  let y: number, m: number, d: number;
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (dmy) [y, m, d] = [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])];
  else {
    const parsed = new Date(`${text} 12:00 UTC`);
    if (Number.isNaN(parsed.getTime())) return null;
    [y, m, d] = [
      parsed.getUTCFullYear(),
      parsed.getUTCMonth() + 1,
      parsed.getUTCDate(),
    ];
  }
  const out = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const check = parseISO(out);
  return isValid(check) && check.getDate() === d ? out : null;
}

export type ValueIssue = { fieldId: string; message: string };

const VALUE_PATH_PREFIX = "values.";

/** Where a cell's problems are reported in a failure's field errors: the path of its input. */
export const valuePath = (fieldId: string) => `${VALUE_PATH_PREFIX}${fieldId}`;

/** The cell problems in a failure's field errors, for highlighting the worksheet grid. */
export function valueIssuesFrom(
  fieldErrors: Record<string, string[]> | undefined,
): ValueIssue[] {
  return Object.entries(fieldErrors ?? {}).flatMap(([path, messages]) =>
    path.startsWith(VALUE_PATH_PREFIX)
      ? messages.map((message) => ({
          fieldId: path.slice(VALUE_PATH_PREFIX.length),
          message,
        }))
      : [],
  );
}

/**
 * 3.2 / 3.4 — validate a worksheet's values against the frozen template fields.
 * `requireFilled` enforces required fields (submission); type checks always apply.
 */
export function validateValues(
  fields: TemplateField[],
  values: WorksheetValues,
  { requireFilled }: { requireFilled: boolean },
): ValueIssue[] {
  const issues: ValueIssue[] = [];
  for (const field of fields) {
    const value = values[field.id];
    const push = (message: string) =>
      issues.push({ fieldId: field.id, message });
    if (isBlank(value)) {
      if (requireFilled && field.required) push(`${field.name} is required`);
      continue;
    }
    switch (field.type) {
      case "number":
        if (typeof value !== "number") push(`${field.name} must be a number`);
        break;
      case "date":
        if (typeof value !== "string" || normalizeDateText(value) !== value)
          push(`${field.name} must be a valid date`);
        break;
      case "dropdown":
        if (typeof value !== "string" || !field.options.includes(value))
          push(`${field.name} must be one of: ${field.options.join(", ")}`);
        break;
      case "file":
        if (!isFileRef(value)) push(`${field.name} must be an uploaded file`);
        break;
      case "text":
        if (typeof value !== "string") push(`${field.name} must be text`);
        break;
    }
  }
  return issues;
}

/**
 * Parse a block of cells copied from Excel (TSV). Handles quoted cells with embedded
 * tabs/newlines the way Excel writes them.
 */
export function parseClipboardGrid(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const src = text.replace(/\r\n?/g, "\n");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") inQuotes = true;
    else if (ch === "\t") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
