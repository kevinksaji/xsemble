import ExcelJS from "exceljs";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";

import { detectColumns } from "@/lib/domain/excel-import";

import { buildXlsx, readSheetUpload } from "./spreadsheet";

const ACCOUNTING = '_("$"* #,##0.00_);_("$"* (#,##0.00);_("$"* "-"??_);_(@_)';

async function upload(buffer: Buffer | ArrayBuffer, name = "file.xlsx") {
  const formData = new FormData();
  formData.set("file", new File([new Uint8Array(buffer)], name));
  const read = await readSheetUpload(formData);
  if (!read.ok) throw new Error(read.message);
  return read.data;
}

/** Edits the first sheet's XML, to store rules the way Excel does rather than how exceljs does. */
async function patchSheet(
  buffer: ArrayBuffer,
  edit: (xml: string) => string,
): Promise<Buffer> {
  const zip = await JSZip.loadAsync(buffer);
  const path = "xl/worksheets/sheet1.xml";
  zip.file(path, edit(await zip.file(path)!.async("string")));
  return zip.generateAsync({ type: "nodebuffer" });
}

describe("2.6 reading an Excel file's formats and dropdowns", () => {
  it("suggests Currency for Accounting cells and Dropdown for Excel dropdowns", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Projects");
    const lists = wb.addWorksheet("Lists", { state: "hidden" });
    ["Red", "Amber", "Green"].forEach((v, i) => {
      lists.getCell(i + 1, 1).value = v;
    });
    ["Up", "Down"].forEach((v, i) => {
      lists.getCell(i + 1, 2).value = v;
    });
    wb.definedNames.add("Lists!$B$1:$B$2", "TrendList");
    ws.addRow(["PMC", "Budget", "Status", "RAG", "Trend", "Cost", "Notes"]);
    ws.addRow(["Sarah Tan", 4.5, "On track", "Red", "Up", null, "x"]);
    ws.addRow(["Bryan Koh", 28.4, "At risk", "Green", "Down", null, "y"]);
    for (let r = 2; r <= 3; r++) ws.getCell(r, 2).numFmt = ACCOUNTING;
    ws.getColumn(6).numFmt = '"$"#,##0.00'; // formatted, but no values yet
    ws.getCell("E2").dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: ["TrendList"],
    };
    const base = await wb.xlsx.writeBuffer();
    // Excel stores a dropdown on a whole column, and a list on another sheet in the 2010 form.
    const buffer = await patchSheet(base, (xml) =>
      xml
        .replace(
          "</dataValidations>",
          `<dataValidation type="list" allowBlank="1" sqref="C2:C1048576"><formula1>&quot;On track,At risk,Delayed&quot;</formula1></dataValidation></dataValidations>`,
        )
        .replace(
          "</worksheet>",
          `<extLst><ext uri="{CCE6A557-97BC-4b89-ADB6-D9C93CAAB3DF}" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main"><x14:dataValidations xmlns:xm="http://schemas.microsoft.com/office/excel/2006/main" count="1"><x14:dataValidation type="list" allowBlank="1"><x14:formula1><xm:f>Lists!$A$1:$A$3</xm:f></x14:formula1><xm:sqref>D2:D1048576</xm:sqref></x14:dataValidation></x14:dataValidations></ext></extLst></worksheet>`,
        ),
    );

    const sheet = await upload(buffer);
    expect(sheet.rows).toHaveLength(2);
    const cols = detectColumns(sheet);
    expect(cols.map((c) => [c.header, c.suggestedType])).toEqual([
      ["PMC", "text"],
      ["Budget", "currency"],
      ["Status", "dropdown"],
      ["RAG", "dropdown"],
      ["Trend", "dropdown"],
      ["Cost", "currency"],
      ["Notes", "text"],
    ]);
    expect(cols[2].suggestedOptions).toEqual([
      "On track",
      "At risk",
      "Delayed",
    ]);
    expect(cols[3].suggestedOptions).toEqual(["Red", "Amber", "Green"]);
    expect(cols[4].suggestedOptions).toEqual(["Up", "Down"]);
  });

  it("reads a CSV with no hints", async () => {
    const sheet = await upload(
      new TextEncoder().encode("PMC,Budget\nSarah Tan,$4.50\n").buffer,
      "file.csv",
    );
    expect(sheet.hints).toBeUndefined();
    expect(detectColumns(sheet)[1].suggestedType).toBe("currency");
  });
});

describe("2.9 downloading money", () => {
  it("writes Currency values as numbers with a dollar format", async () => {
    const buffer = await buildXlsx(
      "Master",
      [{ header: "PMC" }, { header: "Budget", numFmt: '"$"#,##0.00' }],
      [["Sarah Tan", 4.5]],
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    const cell = wb.worksheets[0].getCell("B2");
    expect(cell.value).toBe(4.5);
    expect(cell.numFmt).toBe('"$"#,##0.00');
  });
});
