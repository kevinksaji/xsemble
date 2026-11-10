"use client";

import "./globals.css";

import { ErrorFallback } from "@/components/common/error-fallback";

/**
 * The last resort, when the root layout itself fails. It replaces the whole document, so it
 * brings its own `<html>`, `<body>` and styles (the root layout's fonts are not loaded).
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <html lang="en-SG" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">
        <title>Something went wrong · xSemble</title>
        <ErrorFallback error={error} retry={retry} main />
      </body>
    </html>
  );
}
