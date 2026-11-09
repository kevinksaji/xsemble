import "server-only";

import { parse } from "csv-parse/sync";
import ExcelJS from "exceljs";

import type { RawCell, SheetData } from "@/lib/domain/excel-import";
import { AppError, isAppError } from "@/lib/errors/app-error";
import { type ActionResult, failure, ok } from "@/lib/errors/result";

const MAX_SPREADSHEET_MB = 10;
const MAX_ROWS = 5_000;
const MAX_COLUMNS = 100;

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

async function readXlsx(buffer: Buffer): Promise<SheetData> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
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
  return { headers, rows };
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
  const name = file.name.toLowerCase();
  if (file.size > MAX_SPREADSHEET_MB * 1024 * 1024)
    throw new AppError("file_too_large", {
      params: { maxMb: MAX_SPREADSHEET_MB },
    });
  const buffer = Buffer.from(await file.arrayBuffer());
  if (name.endsWith(".xlsx")) return readXlsx(buffer);
  if (name.endsWith(".csv")) return readCsv(buffer);
  throw new AppError("file_type_unsupported");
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

export type XlsxColumn = { header: string; width?: number };
export type XlsxCell =
  string | number | null | { text: string; hyperlink: string };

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
  for (const row of rows) {
    const added = ws.addRow(
      row.map((cell) =>
        cell && typeof cell === "object"
          ? { text: cell.text, hyperlink: cell.hyperlink }
          : cell,
      ),
    );
    row.forEach((cell, i) => {
      if (cell && typeof cell === "object")
        added.getCell(i + 1).font = {
          color: { argb: "FF0563C1" },
          underline: true,
        };
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
