import { describe, expect, it } from "vitest";

import { mapValuesToFields } from "./copy-rows";
import {
  detectColumns,
  distinctOptions,
  isCurrencyFormat,
  suggestFieldType,
} from "./excel-import";
import type { TemplateField } from "./fields";
import {
  coerceCell,
  formatAmount,
  hasCurrencySymbol,
  parseAmount,
  validateValues,
} from "./worksheet";

const budget: TemplateField = {
  id: "b",
  name: "Budget",
  type: "currency",
  required: true,
  options: [],
};

describe("1.3 Currency amounts", () => {
  it.each([
    ["10", 10],
    ["$10", 10],
    ["$1,234.50", 1234.5],
    ["S$1,234.50", 1234.5],
    ["SGD 5", 5],
    ["sgd5", 5],
    ["-$5", -5],
    ["$-5", -5],
    ["(1,234.50)", -1234.5],
    ["$ (5.25)", -5.25],
    ["$ -", 0],
    [".5", 0.5],
  ])("reads %s as %d", (text, amount) => {
    expect(parseAmount(text)).toBe(amount);
  });

  it.each(["", "$", "abc", "1e5", "$10 or so", "10$", "-", "1.2.3"])(
    "refuses %j",
    (text) => {
      expect(parseAmount(text)).toBeNull();
    },
  );

  it("tells money from plain numbers", () => {
    expect(hasCurrencySymbol("$10")).toBe(true);
    expect(hasCurrencySymbol("(S$5)")).toBe(true);
    expect(hasCurrencySymbol("-SGD 5")).toBe(true);
    expect(hasCurrencySymbol("10")).toBe(false);
  });

  it("formats amounts as Singapore dollars to the cent", () => {
    expect(formatAmount(10)).toBe("$10.00");
    expect(formatAmount(1234.5)).toBe("$1,234.50");
    expect(formatAmount(-5)).toBe("-$5.00");
    expect(formatAmount(0)).toBe("$0.00");
  });

  it("stores what an officer types as a number, rounded to the cent", () => {
    expect(coerceCell(budget, "$10")).toBe(10);
    expect(coerceCell(budget, " S$1,234.567 ")).toBe(1234.57);
    expect(coerceCell(budget, "")).toBeNull();
    expect(coerceCell(budget, "ten dollars")).toBe("ten dollars");
  });

  it("flags anything that is not an amount", () => {
    expect(
      validateValues([budget], { b: 10 }, { requireFilled: true }),
    ).toEqual([]);
    expect(
      validateValues([budget], { b: "ten" }, { requireFilled: true }),
    ).toEqual([
      { fieldId: "b", message: "Budget must be an amount, such as $1,234.50" },
    ]);
  });

  it("2.10 carries amounts between Number and Currency fields", () => {
    const number: TemplateField = { ...budget, id: "n", type: "number" };
    expect(mapValuesToFields({ n: 12.5 }, [number], [budget])).toEqual({
      b: 12.5,
    });
    expect(mapValuesToFields({ b: 12.5 }, [budget], [number])).toEqual({
      n: 12.5,
    });
  });
});

describe("2.6 suggested types from an Excel file's hints", () => {
  it("knows Currency and Accounting number formats", () => {
    expect(isCurrencyFormat('"$"#,##0.00')).toBe(true);
    expect(
      isCurrencyFormat('_("$"* #,##0.00_);_("$"* (#,##0.00);_("$"* "-"??_)'),
    ).toBe(true);
    expect(isCurrencyFormat("[$S$-4809] #,##0.00")).toBe(true);
    expect(isCurrencyFormat("#,##0.00")).toBe(false);
    expect(isCurrencyFormat("0.0%")).toBe(false);
    expect(isCurrencyFormat(undefined)).toBe(false);
  });

  it("suggests Currency for numbers formatted as money", () => {
    expect(suggestFieldType([4.5, 28.4], { currency: true }).type).toBe(
      "currency",
    );
    expect(suggestFieldType([4.5, 28.4]).type).toBe("number");
  });

  it("suggests Currency for values written as money (a CSV)", () => {
    expect(suggestFieldType(["$4.50", "$1,200", "300"]).type).toBe("currency");
    expect(suggestFieldType(["$4.50", "soon"]).type).toBe("text");
  });

  it("uses the hint when a column has no values yet", () => {
    expect(suggestFieldType([null, null], { currency: true }).type).toBe(
      "currency",
    );
    expect(suggestFieldType([], { options: ["Up", "Down"] })).toEqual({
      type: "dropdown",
      options: ["Up", "Down"],
    });
    expect(suggestFieldType([]).type).toBe("text");
  });

  it("prefers an Excel dropdown's choices over the values seen", () => {
    expect(
      suggestFieldType(["On track", "At risk"], {
        options: ["On track", "At risk", "Delayed"],
      }),
    ).toEqual({
      type: "dropdown",
      options: ["On track", "At risk", "Delayed"],
    });
  });

  it("offers each column's distinct values for a switch to Dropdown", () => {
    const cols = detectColumns({
      headers: ["PMC", "Status", "Trend"],
      rows: [
        ["Sarah Tan", "On track", "Up"],
        ["Bryan Koh", "at risk", null],
        ["Aisha Rahman", "On Track", "Down"],
      ],
      hints: [{}, {}, { options: ["Up", "Flat", "Down"] }],
    });
    expect(cols[1].suggestedType).toBe("text");
    expect(cols[1].valueOptions).toEqual(["On track", "at risk"]);
    expect(cols[2].suggestedType).toBe("dropdown");
    expect(cols[2].valueOptions).toEqual(["Up", "Flat", "Down"]);
  });

  it("keeps options within the template's limits", () => {
    const many = Array.from({ length: 250 }, (_, i) => `Option ${i}`);
    expect(distinctOptions(many)).toHaveLength(200);
    expect(distinctOptions(["", " a ", "A", "x".repeat(201), "b"])).toEqual([
      "a",
      "b",
    ]);
  });
});
