import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import eslintConfigPrettier from "eslint-config-prettier/flat";
import simpleImportSort from "eslint-plugin-simple-import-sort";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "src/components/ui/**",
    "drizzle/**",
  ]),
  {
    plugins: { "simple-import-sort": simpleImportSort },
    rules: {
      "simple-import-sort/imports": [
        "error",
        {
          groups: [
            // Side-effect imports, Node builtins, packages, `@/` aliases, then relative.
            ["^\\u0000"],
            ["^node:"],
            ["^@?\\w"],
            ["^@/"],
            ["^\\."],
          ],
        },
      ],
      "simple-import-sort/exports": "error",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { ignoreRestSiblings: true, argsIgnorePattern: "^_" },
      ],
    },
  },
  {
    // UI (every file under src/app except Route Handlers, plus src/components) reads through
    // src/data and writes through src/actions — never the repositories or the database.
    files: ["src/app/**", "src/components/**"],
    ignores: ["src/app/api/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/repositories/*", "@/lib/db", "@/db/*"],
              message: "UI reads via @/data/* and writes via @/actions/*.",
            },
          ],
        },
      ],
    },
  },
  {
    // Actions and the read layer reach the database only through repositories.
    files: ["src/actions/**", "src/data/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/lib/db", "@/db/*"],
              allowTypeImports: true,
              message: "Go through src/repositories/*.",
            },
          ],
        },
      ],
    },
  },
  {
    // Repositories, pure domain rules and scripts also run outside Next.js: the seed, migrate and
    // deadline-sweep scripts load them with plain Node, where Next-only modules crash on import.
    files: [
      "src/repositories/**",
      "src/lib/domain/**",
      "src/lib/jobs/**",
      "scripts/**",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "next/navigation",
                "next/headers",
                "next/cache",
                "@/lib/auth/dal",
                "@/lib/define-action",
                "@/lib/errors/server",
              ],
              message:
                "Only loads inside Next.js, but this code also runs in plain Node scripts. Use @/lib/errors/app-error, catalog or result instead.",
            },
          ],
        },
      ],
    },
  },
  eslintConfigPrettier,
]);

export default eslintConfig;
