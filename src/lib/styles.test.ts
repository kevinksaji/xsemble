import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Typography and colour stay on the shadcn theme: Geist everywhere, the type scale from
 * Tailwind, and colours from the theme tokens (`primary`, `muted-foreground`, `success`, …).
 * `src/components/ui/` is shadcn's own generated code and is exempt.
 */
const RULES: { name: string; pattern: RegExp; use: string }[] = [
  {
    name: "monospace font",
    pattern: /\bfont-mono\b/,
    use: "the default font (use shadcn's Kbd for keys)",
  },
  {
    name: "hand-set font size",
    pattern: /\btext-\[[\d.]+(?:px|rem|em)\]/,
    use: "text-xs / text-sm, or a component's own size",
  },
  {
    name: "raw palette colour",
    pattern:
      /\b(?:bg|text|border|ring|fill|stroke|from|to)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}\b/,
    use: "a theme token such as bg-success, text-destructive or text-muted-foreground",
  },
];

const SRC = path.resolve(import.meta.dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory())
      return full === path.join(SRC, "components", "ui")
        ? []
        : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith(".test.ts")
      ? [full]
      : [];
  });
}

describe("styling standards", () => {
  const files = sourceFiles(SRC);

  it("scans the app's source", () => {
    expect(files.length).toBeGreaterThan(50);
  });

  for (const { name, pattern, use } of RULES)
    it(`has no ${name} outside components/ui — use ${use}`, () => {
      const offenders = files.flatMap((file) =>
        readFileSync(file, "utf8")
          .split("\n")
          .flatMap((line, i) =>
            pattern.test(line)
              ? [`${path.relative(SRC, file)}:${i + 1}  ${line.trim()}`]
              : [],
          ),
      );
      expect(offenders).toEqual([]);
    });
});
