import { format } from "date-fns";

import {
  type FieldType,
  MAX_FIELD_NAME_LENGTH,
  newFieldId,
  type TemplateField,
} from "./fields";
import { PMC_COLUMN } from "./officer";
import { hasCurrencySymbol, normalizeDateText, parseAmount } from "./worksheet";

/** A normalised spreadsheet cell, independent of the reader (exceljs / csv-parse). */
/**
 * Spreadsheets the app reads: .xlsx or .csv, at most 10 MB. Checked in the browser before upload
 * (DSS WU-12, error prevention) and again by the server; next.config.ts allows request bodies a
 * little larger, so an oversized file gets this message rather than a framework error.
 */
export const MAX_SPREADSHEET_MB = 10;
const SPREADSHEET_EXTENSIONS = [".xlsx", ".csv"];

/** Why a file cannot be read as a spreadsheet, as an error code; null when it can. */
export function spreadsheetFileProblem(file: {
  name: string;
  size: number;
}): "file_type_unsupported" | "file_too_large" | null {
  const name = file.name.toLowerCase();
  if (!SPREADSHEET_EXTENSIONS.some((ext) => name.endsWith(ext)))
    return "file_type_unsupported";
  if (file.size > MAX_SPREADSHEET_MB * 1024 * 1024) return "file_too_large";
  return null;
}

export type RawCell = string | number | boolean | Date | null;

/**
 * 2.6 — what an .xlsx says about a column beyond its values: whether its cells are formatted as
 * Currency or Accounting, and the choices of an Excel dropdown (a data validation list) on it.
 * A CSV has none.
 */
export type ColumnHint = { currency?: boolean; options?: string[] };

export type SheetData = {
  headers: RawCell[];
  rows: RawCell[][];
  /** By column index, like `headers`; absent for a CSV. */
  hints?: ColumnHint[];
};

export type HeaderIssue = "blank" | "duplicate" | "unsupported";

export type DetectedColumn = {
  index: number;
  header: string;
  suggestedType: FieldType;
  suggestedOptions: string[];
  /** The column's distinct values: the options when the PMO switches it to Dropdown by hand. */
  valueOptions: string[];
  issues: HeaderIssue[];
};

const DROPDOWN_MAX_OPTIONS = 12;
/** The most options a Dropdown field holds, and the longest one (the template field schema's limits). */
export const MAX_DROPDOWN_OPTIONS = 200;
export const MAX_OPTION_LENGTH = 200;

/**
 * Distinct, non-blank values in first-seen order, ignoring case, as Dropdown options: within the
 * template schema's limits.
 */
export function distinctOptions(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const value = raw.trim();
    const key = value.toLowerCase();
    if (!value || value.length > MAX_OPTION_LENGTH || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length === MAX_DROPDOWN_OPTIONS) break;
  }
  return out;
}

/**
 * Whether an Excel number format shows money: Currency and Accounting formats carry a currency
 * symbol (`"$"#,##0.00`, `_("$"* #,##0.00_)…`, `[$S$-4809] #,##0.00`).
 */
export function isCurrencyFormat(numFmt: string | undefined): boolean {
  return !!numFmt && /[$€£¥]/.test(numFmt);
}

export function rawToText(cell: RawCell): string {
  if (cell === null) return "";
  if (cell instanceof Date) return format(cell, "yyyy-MM-dd");
  return String(cell).trim();
}

function isNumeric(cell: RawCell): boolean {
  if (typeof cell === "number") return Number.isFinite(cell);
  if (typeof cell !== "string") return false;
  const t = cell.trim().replace(/,/g, "");
  return t !== "" && Number.isFinite(Number(t));
}

function isDateLike(cell: RawCell): boolean {
  if (cell instanceof Date) return true;
  return (
    typeof cell === "string" &&
    /\d/.test(cell) &&
    normalizeDateText(cell.trim()) !== null
  );
}

/** "$1,200" or "(S$5)": text written as money. Plain numbers count as amounts too. */
function isAmount(cell: RawCell): boolean {
  if (typeof cell === "number") return Number.isFinite(cell);
  return typeof cell === "string" && parseAmount(cell) !== null;
}

/**
 * 2.6 — suggest a field type for a column. An Excel dropdown on it → Dropdown with its choices;
 * cells formatted as Currency or Accounting, or values written as money ("$1,200") → Currency;
 * all numbers → Number; all dates → Date; a small repeated set of values → Dropdown; otherwise
 * Text. The hint decides even when the column has no values yet (a file of headers only).
 */
export function suggestFieldType(
  values: RawCell[],
  hint: ColumnHint = {},
): {
  type: FieldType;
  options: string[];
} {
  if (hint.options && hint.options.length > 0)
    return { type: "dropdown", options: hint.options };
  const filled = values.filter((v) => v !== null && rawToText(v) !== "");
  if (filled.length === 0)
    return { type: hint.currency ? "currency" : "text", options: [] };
  if (filled.every(isNumeric))
    return { type: hint.currency ? "currency" : "number", options: [] };
  if (
    filled.every(isAmount) &&
    filled.some((v) => typeof v === "string" && hasCurrencySymbol(v))
  )
    return { type: "currency", options: [] };
  if (filled.every(isDateLike)) return { type: "date", options: [] };
  const distinct = [...new Set(filled.map(rawToText))];
  if (
    filled.length >= 4 &&
    distinct.length <= DROPDOWN_MAX_OPTIONS &&
    distinct.length * 2 <= filled.length
  ) {
    return { type: "dropdown", options: distinct };
  }
  return { type: "text", options: [] };
}

const EXCEL_ERROR = /^#(N\/A|REF!|NAME\?|DIV\/0!|NULL!|VALUE!|NUM!)$/;

/** Headers that can't become a field name as-is: Excel errors, dates/booleans, or over-long text. */
function isUnsupportedHeader(raw: RawCell, header: string): boolean {
  if (raw instanceof Date || typeof raw === "boolean") return true;
  return EXCEL_ERROR.test(header) || header.length > MAX_FIELD_NAME_LENGTH;
}

/** 2.7 — completely blank Excel rows are not rows of data. */
export function nonBlankRows(rows: RawCell[][]): RawCell[][] {
  return rows.filter((r) => r.some((c) => c !== null && rawToText(c) !== ""));
}

/** 2.6 — one detected column per header, in Excel order, with blank/duplicate/unsupported flagged. */
export function detectColumns(sheet: SheetData): DetectedColumn[] {
  const rows = nonBlankRows(sheet.rows);
  const width = Math.max(sheet.headers.length, ...rows.map((r) => r.length), 0);
  const counts = new Map<string, number>();
  const headers = Array.from({ length: width }, (_, i) =>
    rawToText(sheet.headers[i] ?? null),
  );
  headers.forEach(
    (h) =>
      h && counts.set(h.toLowerCase(), (counts.get(h.toLowerCase()) ?? 0) + 1),
  );

  return headers.map((header, index) => {
    const values = rows.map((r) => r[index] ?? null);
    const issues: HeaderIssue[] = [];
    const raw = sheet.headers[index] ?? null;
    if (!header) issues.push("blank");
    else if ((counts.get(header.toLowerCase()) ?? 0) > 1)
      issues.push("duplicate");
    if (header && isUnsupportedHeader(raw, header)) issues.push("unsupported");
    const hint = sheet.hints?.[index];
    const { type, options } = suggestFieldType(values, hint);
    return {
      index,
      header,
      suggestedType: type,
      suggestedOptions: options,
      valueOptions: hint?.options?.length
        ? hint.options
        : distinctOptions(values.map(rawToText)),
      issues,
    };
  });
}

export const HEADER_ISSUE_LABELS: Record<HeaderIssue, string> = {
  blank: "Blank header — name it or exclude the column",
  duplicate: "Duplicate header — rename or exclude one",
  unsupported:
    "Unsupported header (not plain text, or too long) — rename or exclude",
};

/** Mapping chosen by the PMO in the import dialog. */
export type ColumnMapping = {
  index: number;
  include: boolean;
  name: string;
  type: FieldType;
  required: boolean;
  options: string[];
};

export type ImportPlan = {
  fields: TemplateField[];
  /** Column index → the new field it fills, for every included column. */
  columns: Map<number, string>;
};

/**
 * 2.6 — the included columns as template fields, in file order (validate with
 * `importMappingSchema`). The first column names each officer (PMC), so it is never a field.
 */
export function buildFields(mappings: ColumnMapping[]): ImportPlan {
  const columns = new Map<number, string>();
  const fields: TemplateField[] = [];
  for (const m of [...mappings].sort((a, b) => a.index - b.index)) {
    if (!m.include || m.index === PMC_COLUMN) continue;
    const id = newFieldId();
    columns.set(m.index, id);
    fields.push({
      id,
      name: m.name.trim(),
      type: m.type,
      required: m.required,
      options: m.type === "dropdown" ? m.options : [],
    });
  }
  return { fields, columns };
}
