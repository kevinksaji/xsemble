import { describe, expect, it } from "vitest";

import {
  columnNumber,
  decodeXml,
  listRulesFromSheetXml,
  parseListSource,
  parseRange,
  parseSqref,
  ruleForColumn,
} from "./xlsx-lists";

describe("2.6 Excel dropdowns read from a sheet's XML", () => {
  it("reads cell references and ranges", () => {
    expect(columnNumber("A")).toBe(1);
    expect(columnNumber("AB")).toBe(28);
    expect(parseRange("C2")).toEqual({ top: 2, left: 3, bottom: 2, right: 3 });
    expect(parseRange("$A$1:$A$3")).toEqual({
      top: 1,
      left: 1,
      bottom: 3,
      right: 1,
    });
    expect(parseRange("C:C")).toEqual({
      top: 1,
      left: 3,
      bottom: 1_048_576,
      right: 3,
    });
    expect(parseRange("C")).toBeNull();
    expect(parseRange("B5:B2")).toBeNull();
    expect(parseSqref("B2:B1048576 D2")).toHaveLength(2);
  });

  it("decodes XML text", () => {
    expect(decodeXml("&quot;A &amp; B&quot;&#44;&#x43;")).toBe('"A & B",C');
  });

  it("finds list rules in both the classic and the Excel 2010 form", () => {
    const xml = `<worksheet>
      <dataValidations count="3">
        <dataValidation type="list" allowBlank="1" sqref="C2:C1048576"><formula1>&quot;On track,At risk,Delayed&quot;</formula1></dataValidation>
        <dataValidation type="whole" sqref="E2:E10"><formula1>1</formula1></dataValidation>
        <dataValidation type="list" sqref="F2"/>
      </dataValidations>
      <extLst><ext uri="{CCE6A557-97BC-4b89-ADB6-D9C93CAAB3DF}"><x14:dataValidations count="1">
        <x14:dataValidation type="list" allowBlank="1"><x14:formula1><xm:f>'My lists'!$A$1:$A$3</xm:f></x14:formula1><xm:sqref>D2:D500</xm:sqref></x14:dataValidation>
      </x14:dataValidations></ext></extLst>
    </worksheet>`;
    const rules = listRulesFromSheetXml(xml);
    expect(rules.map((r) => r.formula)).toEqual([
      '"On track,At risk,Delayed"',
      "'My lists'!$A$1:$A$3",
    ]);
    expect(ruleForColumn(rules, 3)?.formula).toBe('"On track,At risk,Delayed"');
    expect(ruleForColumn(rules, 4)?.formula).toBe("'My lists'!$A$1:$A$3");
    expect(ruleForColumn(rules, 5)).toBeUndefined();
  });

  it("ignores a rule on the header row only", () => {
    const rules = listRulesFromSheetXml(
      `<dataValidation type="list" sqref="B1"><formula1>"a,b"</formula1></dataValidation>`,
    );
    expect(ruleForColumn(rules, 2)).toBeUndefined();
  });

  it("works out where a list's choices come from", () => {
    expect(parseListSource('"On track,At risk"')).toEqual({
      kind: "inline",
      options: ["On track", "At risk"],
    });
    expect(parseListSource("Lists!$A$1:$A$3")).toEqual({
      kind: "range",
      sheet: "Lists",
      range: { top: 1, left: 1, bottom: 3, right: 1 },
    });
    expect(parseListSource("='It''s'!$B:$B")).toMatchObject({
      kind: "range",
      sheet: "It's",
    });
    expect(parseListSource("$H$2:$H$5")).toMatchObject({
      kind: "range",
      sheet: null,
    });
    expect(parseListSource("StatusList")).toEqual({
      kind: "name",
      name: "StatusList",
    });
    expect(parseListSource("INDIRECT(A1)")).toBeNull();
  });
});
