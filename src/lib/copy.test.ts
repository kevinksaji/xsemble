import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * SGDS writing guide, for every piece of text the app can show: no contractions ("do not", never
 * "don't") and no "please". Checks string literals, template text and JSX text in the app's
 * source; comments, imports and tests are skipped. `src/components/ui/` is shadcn's generated
 * code and is exempt. Error messages are checked more strictly in `errors/errors.test.ts`.
 */
const RULES: { name: string; pattern: RegExp }[] = [
  {
    name: "contraction",
    pattern:
      /\b\w+n['’]t\b|\b\w+['’](re|ve|ll|d|m)\b|\b(it|that|there|what|who|here|let)['’]s\b/i,
  },
  { name: "please", pattern: /\bplease\b/i },
];

const SRC = path.resolve(import.meta.dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory())
      return full === path.join(SRC, "components", "ui")
        ? []
        : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
      ? [full]
      : [];
  });
}

/** Every piece of literal text in a file, with its line: strings, template text and JSX text. */
function textsIn(file: string): { line: number; text: string }[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const out: { line: number; text: string }[] = [];
  const add = (node: ts.Node, text: string) =>
    out.push({
      line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
      // JSX text keeps HTML entities as written.
      text: text.replaceAll("&apos;", "'").replaceAll("&rsquo;", "’"),
    });
  const visit = (node: ts.Node) => {
    if (
      ts.isImportDeclaration(node) ||
      ts.isExportDeclaration(node) ||
      ts.isExternalModuleReference(node)
    )
      return;
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    )
      add(node, node.text);
    else if (ts.isJsxText(node)) add(node, node.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

describe("copy standards (SGDS)", () => {
  const files = sourceFiles(SRC);
  const texts = files.flatMap((file) =>
    textsIn(file).map((t) => ({ ...t, file: path.relative(SRC, file) })),
  );

  it("scans the app's text", () => {
    expect(texts.length).toBeGreaterThan(500);
  });

  for (const { name, pattern } of RULES)
    it(`has no ${name} in text the app shows`, () => {
      const offenders = texts
        .filter(({ text }) => pattern.test(text))
        .map(({ file, line, text }) => `${file}:${line}  ${text.trim()}`);
      expect(offenders).toEqual([]);
    });
});
