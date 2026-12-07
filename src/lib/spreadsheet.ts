import "server-only";

import { parse } from "csv-parse/sync";
import ExcelJS from "exceljs";
import JSZip from "jszip";

import {
  type ColumnHint,
  distinctOptions,
  isCurrencyFormat,
  MAX_SPREADSHEET_MB,
  type RawCell,
  rawToText,
  type SheetData,
  spreadsheetFileProblem,
} from "@/lib/domain/excel-import";
import { MAX_DROPDOWN_OPTIONS } from "@/lib/domain/fields";
import { AppError, isAppError } from "@/lib/errors/app-error";
import { type ActionResult, failure, ok } from "@/lib/errors/result";
import {
  type CellRange,
  decodeXml,
  type ListRule,
  listRulesFromSheetXml,
  parseListSource,
  ruleForColumn,
} from "@/lib/xlsx-lists";

const MAX_ROWS = 5_000;
const MAX_COLUMNS = 100;
/** Data rows looked at to find a column's number format. */
const FORMAT_SAMPLE_ROWS = 200;
/** Cells read from a dropdown's source range (it is cut to `MAX_DROPDOWN_OPTIONS` choices). */
const MAX_LIST_CELLS = 2_000;

function normaliseExcelValue(value: ExcelJS.CellValue): RawCell {
  if (value === null || value === undefined) return null;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  )
    return value;
  if (value instanceof Date) return value;
  if ("richText" in value) return value.richText.map((r) => r.text).join("");
  if ("hyperlink" in value)
    return typeof value.text === "string"
      ? value.text
      : String(value.text ?? "");
  if ("error" in value) return value.error;
  if ("result" in value) {
    const r = value.result;
    if (r === undefined || r === null) return null;
    if (typeof r === "object" && !(r instanceof Date)) return r.error;
    return r;
  }
  return null;
}

/**
 * The dropdown rules of the sheet named `sheetName`, read from its XML (see `xlsx-lists.ts` for
 * why not through exceljs). The sheet's file is found from workbook.xml and its relationships.
 */
async function readListRules(
  buffer: Buffer,
  sheetName: string,
): Promise<ListRule[]> {
  const zip = await JSZip.loadAsync(buffer);
  const workbook = await zip.file("xl/workbook.xml")?.async("string");
  const rels = await zip.file("xl/_rels/workbook.xml.rels")?.async("string");
  if (!workbook || !rels) return [];
  const sheet = [...workbook.matchAll(/<(?:\w+:)?sheet\b([^>]*)\/?>/g)]
    .map(([, attrs]) => ({
      name: decodeXml(/\bname="([^"]*)"/.exec(attrs)?.[1] ?? ""),
      relId: /\s\w+:id="([^"]*)"/.exec(attrs)?.[1],
    }))
    .find((s) => s.name === sheetName);
  if (!sheet?.relId) return [];
  const target = [...rels.matchAll(/<Relationship\b([^>]*)\/?>/g)]
    .map(([, attrs]) => ({
      id: /\bId="([^"]*)"/.exec(attrs)?.[1],
      target: /\bTarget="([^"]*)"/.exec(attrs)?.[1],
    }))
    .find((r) => r.id === sheet.relId)?.target;
  if (!target) return [];
  const path = target.startsWith("/")
    ? target.slice(1)
    : `xl/${target.replace(/^\.\//, "")}`;
  const xml = await zip.file(path)?.async("string");
  return xml ? listRulesFromSheetXml(xml) : [];
}

/** The text of every cell in a range, row by row, stopping after `MAX_LIST_CELLS`. */
function rangeTexts(sheet: ExcelJS.Worksheet, range: CellRange): string[] {
  const out: string[] = [];
  const bottom = Math.min(range.bottom, sheet.rowCount);
  const right = Math.min(range.right, Math.max(sheet.columnCount, 1));
  for (let r = range.top; r <= bottom; r++)
    for (let c = range.left; c <= right; c++) {
      out.push(rawToText(normaliseExcelValue(sheet.getCell(r, c).value)));
      if (out.length >= MAX_LIST_CELLS) return out;
    }
  return out;
}

/**
 * 2.6 — a dropdown's choices: its inline list, or the cells it points at (on any sheet, hidden
 * ones included, or through a defined name). Empty when they cannot be worked out.
 */
function listOptions(
  wb: ExcelJS.Workbook,
  sheet: ExcelJS.Worksheet,
  formula: string,
  depth = 0,
): string[] {
  const source = parseListSource(formula);
  if (!source) return [];
  switch (source.kind) {
    case "inline":
      return distinctOptions(source.options);
    case "range": {
      const on = source.sheet === null ? sheet : wb.getWorksheet(source.sheet);
      return on ? distinctOptions(rangeTexts(on, source.range)) : [];
    }
    case "name": {
      if (depth > 0) return [];
      const named = wb.definedNames.model.find(
        (n) => n.name.toLowerCase() === source.name.toLowerCase(),
      );
      return distinctOptions(
        (named?.ranges ?? []).flatMap((ref) =>
          listOptions(wb, sheet, ref, depth + 1),
        ),
      ).slice(0, MAX_DROPDOWN_OPTIONS);
    }
  }
}

/**
 * A column's number format: that of its first filled data cell, else of any formatted data cell,
 * else the whole column's (a file of headers only).
 */
function columnNumFmt(ws: ExcelJS.Worksheet, column: number): string {
  const last = Math.min(ws.rowCount, FORMAT_SAMPLE_ROWS + 1);
  let formatted: string | undefined;
  for (let r = 2; r <= last; r++) {
    const cell = ws.getRow(r).getCell(column);
    if (cell.value !== null && cell.value !== undefined && cell.numFmt)
      return cell.numFmt;
    formatted ??= cell.numFmt || undefined;
  }
  return formatted ?? ws.getColumn(column).numFmt ?? "";
}

async function columnHints(
  buffer: Buffer,
  wb: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  width: number,
): Promise<ColumnHint[]> {
  const rules = await readListRules(buffer, ws.name);
  return Array.from({ length: width }, (_, i) => {
    const rule = ruleForColumn(rules, i + 1);
    const options = rule ? listOptions(wb, ws, rule.formula) : [];
    return {
      ...(isCurrencyFormat(columnNumFmt(ws, i + 1)) && { currency: true }),
      ...(options.length > 0 && { options }),
    };
  });
}

async function readXlsx(buffer: Buffer): Promise<SheetData> {
  const wb = new ExcelJS.Workbook();
  try {
    // Dropdowns are read by `columnHints` instead: exceljs expands each one cell by cell.
    await wb.xlsx.load(
      buffer as unknown as Parameters<typeof wb.xlsx.load>[0],
      { ignoreNodes: ["dataValidations", "extLst"] },
    );
  } catch (cause) {
    throw new AppError("file_unreadable", { cause });
  }
  const ws =
    wb.worksheets.find((s) => s.state === "visible") ?? wb.worksheets[0];
  if (!ws) throw new AppError("sheet_empty");
  if (ws.rowCount > MAX_ROWS + 1)
    throw new AppError("sheet_too_many_rows", { params: { max: MAX_ROWS } });
  const width = Math.min(ws.columnCount, MAX_COLUMNS);
  const grid: RawCell[][] = [];
  for (let r = 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const cells: RawCell[] = [];
    for (let c = 1; c <= width; c++)
      cells.push(normaliseExcelValue(row.getCell(c).value));
    grid.push(cells);
  }
  const [headers = [], ...rows] = grid;
  let hints: ColumnHint[] = [];
  try {
    hints = await columnHints(buffer, wb, ws, width);
  } catch {
    // Hints only improve the suggested types; a file whose extras cannot be read still imports.
  }
  return { headers, rows, hints };
}

function readCsv(buffer: Buffer): SheetData {
  let records: string[][];
  try {
    records = parse(buffer, {
      bom: true,
      relax_column_count: true,
      skip_empty_lines: false,
      trim: false,
    });
  } catch (cause) {
    throw new AppError("file_unreadable", { cause });
  }
  if (records.length > MAX_ROWS + 1)
    throw new AppError("sheet_too_many_rows", { params: { max: MAX_ROWS } });
  const [headers = [], ...rows] = records.map((r) =>
    r.slice(0, MAX_COLUMNS).map((c) => (c === "" ? null : c)),
  );
  return { headers, rows };
}

/** Reads the first visible sheet of an .xlsx, or a .csv, into header + rows. */
async function readSpreadsheet(file: File): Promise<SheetData> {
  const problem = spreadsheetFileProblem(file);
  if (problem === "file_too_large")
    throw new AppError(problem, { params: { maxMb: MAX_SPREADSHEET_MB } });
  if (problem) throw new AppError(problem);
  const buffer = Buffer.from(await file.arrayBuffer());
  return file.name.toLowerCase().endsWith(".xlsx")
    ? readXlsx(buffer)
    : readCsv(buffer);
}

/**
 * Server Actions: reads the `file` entry of an upload form into a sheet. A file that can't be
 * used comes back as a failure saying why; a reader crash counts as an unreadable file.
 */
export async function readSheetUpload(
  formData: FormData,
  { requireHeaders = true }: { requireHeaders?: boolean } = {},
): Promise<ActionResult<SheetData & { fileName: string }>> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0)
    return failure("file_required");
  try {
    const sheet = await readSpreadsheet(file);
    if (requireHeaders && sheet.headers.length === 0)
      return failure("sheet_needs_headers");
    return ok({ ...sheet, fileName: file.name });
  } catch (error) {
    return isAppError(error) ? error.failure : failure("file_unreadable");
  }
}

export type XlsxColumn = {
  header: string;
  width?: number;
  /** Excel number format for the column's data cells (`CURRENCY_NUM_FMT` for money). */
  numFmt?: string;
};
export type XlsxCell = string | number | null;

/** RFC 6266 attachment header with a UTF-8 filename, for downloads. */
export function attachmentHeader(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

/** Builds a single-sheet .xlsx with a bold, frozen header row. */
export async function buildXlsx(
  sheetName: string,
  columns: XlsxColumn[],
  rows: XlsxCell[][],
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "xSemble";
  wb.created = new Date();
  const ws = wb.addWorksheet(
    sheetName.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Sheet1",
    {
      views: [{ state: "frozen", ySplit: 1 }],
    },
  );
  ws.columns = columns.map((c) => ({
    header: c.header,
    width: c.width ?? Math.min(48, Math.max(12, c.header.length + 4)),
  }));
  ws.getRow(1).font = { bold: true };
  ws.addRows(rows);
  columns.forEach((c, i) => {
    if (!c.numFmt) return;
    for (let r = 2; r <= rows.length + 1; r++)
      ws.getRow(r).getCell(i + 1).numFmt = c.numFmt;
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
