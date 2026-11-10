import { format } from "date-fns";

import {
  type FieldType,
  MAX_FIELD_NAME_LENGTH,
  newFieldId,
  type TemplateField,
} from "./fields";
import { PMC_COLUMN } from "./officer";
import { normalizeDateText } from "./worksheet";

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

export type SheetData = { headers: RawCell[]; rows: RawCell[][] };

export type HeaderIssue = "blank" | "duplicate" | "unsupported";

export type DetectedColumn = {
  index: number;
  header: string;
  suggestedType: FieldType;
  suggestedOptions: string[];
  issues: HeaderIssue[];
};

const DROPDOWN_MAX_OPTIONS = 12;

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

/**
 * 2.6 — suggest a field type from the imported values: all numbers → Number, all dates → Date,
 * a small repeated set of values → Dropdown, otherwise Text.
 */
export function suggestFieldType(values: RawCell[]): {
  type: FieldType;
  options: string[];
} {
  const filled = values.filter((v) => v !== null && rawToText(v) !== "");
  if (filled.length === 0) return { type: "text", options: [] };
  if (filled.every(isNumeric)) return { type: "number", options: [] };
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
    const { type, options } = suggestFieldType(values);
    return {
      index,
      header,
      suggestedType: type,
      suggestedOptions: options,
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
