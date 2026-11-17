/**
 * 2.6 — Excel dropdowns (data validation lists) read straight from a sheet's XML.
 *
 * exceljs expands every validation range into one entry per cell when it loads a file, so a
 * dropdown on a whole column (`C2:C1048576`, how Excel usually stores one) costs a million
 * entries. `readXlsx` loads with that part skipped and reads the rules here instead. Pure (no
 * I/O), so it is unit-tested; `src/lib/spreadsheet.ts` does the reading.
 */

/** A block of cells, 1-based and inclusive. */
export type CellRange = {
  top: number;
  left: number;
  bottom: number;
  right: number;
};

/** One dropdown rule: the cells it covers and its source (`formula1`). */
export type ListRule = { ranges: CellRange[]; formula: string };

/** Where a dropdown's choices come from. */
export type ListSource =
  | { kind: "inline"; options: string[] }
  | { kind: "range"; sheet: string | null; range: CellRange }
  | { kind: "name"; name: string };

const MAX_ROW = 1_048_576;
const MAX_COL = 16_384;

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

export function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, entity: string) => {
    if (entity[0] === "#")
      return String.fromCodePoint(
        entity[1].toLowerCase() === "x"
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10),
      );
    return ENTITIES[entity] ?? match;
  });
}

/** "A" → 1, "AB" → 28. */
export function columnNumber(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64;
  return n;
}

const CELL = /^\$?([A-Z]{1,3})\$?(\d+)$/i;
const COLUMN = /^\$?([A-Z]{1,3})$/i;
const ROW = /^\$?(\d+)$/;

type End = { col?: number; row?: number };

function parseEnd(text: string): End | null {
  const cell = CELL.exec(text);
  if (cell) return { col: columnNumber(cell[1]), row: Number(cell[2]) };
  const col = COLUMN.exec(text);
  if (col) return { col: columnNumber(col[1]) };
  const row = ROW.exec(text);
  if (row) return { row: Number(row[1]) };
  return null;
}

/** "B2", "B2:B100", "C:C" (a whole column) or "2:5" (whole rows) → a range; null otherwise. */
export function parseRange(text: string): CellRange | null {
  const [a, b, extra] = text.trim().split(":");
  if (extra !== undefined) return null;
  const start = parseEnd(a);
  const end = b === undefined ? start : parseEnd(b);
  if (!start || !end) return null;
  // A bare column ("C") or row ("2") with no colon is a name, not a range.
  if (b === undefined && (start.row === undefined || start.col === undefined))
    return null;
  // Both ends of a range are the same kind: "C:E", "2:5" or "B2:D9".
  if (
    (start.row === undefined) !== (end.row === undefined) ||
    (start.col === undefined) !== (end.col === undefined)
  )
    return null;
  const range = {
    top: start.row ?? 1,
    left: start.col ?? 1,
    bottom: end.row ?? MAX_ROW,
    right: end.col ?? MAX_COL,
  };
  return range.top <= range.bottom && range.left <= range.right ? range : null;
}

/** A `sqref` lists ranges separated by spaces: "B2:B100 D2:D100". */
export function parseSqref(sqref: string): CellRange[] {
  return sqref
    .trim()
    .split(/\s+/)
    .flatMap((part) => {
      const range = parseRange(part);
      return range ? [range] : [];
    });
}

const RULE =
  /<(?:\w+:)?dataValidation\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?dataValidation>)/g;
const FORMULA1 =
  /<(?:\w+:)?formula1>\s*(?:<(?:\w+:)?f>([\s\S]*?)<\/(?:\w+:)?f>|([\s\S]*?))\s*<\/(?:\w+:)?formula1>/;
const SQREF_ELEMENT = /<(?:\w+:)?sqref>([\s\S]*?)<\/(?:\w+:)?sqref>/;

/**
 * Every dropdown rule in a worksheet's XML: the classic `<dataValidation type="list">` and the
 * Excel 2010 form in `<extLst>` (`<x14:dataValidation>`), which Excel uses when the list points
 * at another sheet.
 */
export function listRulesFromSheetXml(xml: string): ListRule[] {
  const rules: ListRule[] = [];
  for (const [, attrs, body = ""] of xml.matchAll(RULE)) {
    if (!/\btype="list"/.test(attrs)) continue;
    const formula = FORMULA1.exec(body);
    const text = formula?.[1] ?? formula?.[2];
    const sqref =
      /\bsqref="([^"]*)"/.exec(attrs)?.[1] ?? SQREF_ELEMENT.exec(body)?.[1];
    if (!text?.trim() || !sqref) continue;
    rules.push({
      ranges: parseSqref(decodeXml(sqref)),
      formula: decodeXml(text).trim(),
    });
  }
  return rules;
}

const SHEET_REF = /^(?:'((?:[^']|'')+)'|([^'!]+))!(.+)$/;
const NAME = /^[A-Za-z_\\][\w.\\]*$/;

/**
 * What a dropdown's `formula1` names: an inline list (`"On track,At risk"`), a block of cells
 * (`Lists!$A$1:$A$3`, `'My lists'!$A:$A`, `$H$2:$H$5` on the same sheet) or a defined name
 * (`StatusList`). Anything else (`INDIRECT(…)`, `OFFSET(…)`) gives null.
 */
export function parseListSource(formula: string): ListSource | null {
  const text = formula.trim().replace(/^=/, "");
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"'))
    return {
      kind: "inline",
      options: text.slice(1, -1).replace(/""/g, '"').split(","),
    };
  const onSheet = SHEET_REF.exec(text);
  if (onSheet) {
    const range = parseRange(onSheet[3]);
    const sheet = onSheet[1]?.replace(/''/g, "'") ?? onSheet[2];
    return range ? { kind: "range", sheet, range } : null;
  }
  const range = parseRange(text);
  if (range) return { kind: "range", sheet: null, range };
  return NAME.test(text) ? { kind: "name", name: text } : null;
}

/**
 * The first dropdown rule that covers data rows of a column (row 2 down; row 1 is the headers),
 * or undefined.
 */
export function ruleForColumn(
  rules: ListRule[],
  column: number,
): ListRule | undefined {
  return rules.find((rule) =>
    rule.ranges.some(
      (r) => r.left <= column && column <= r.right && r.bottom >= 2,
    ),
  );
}
