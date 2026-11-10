"use client";

import { ErrorFallback } from "@/components/common/error-fallback";

/**
 * Errors outside the signed-in app (sign-in and setup pages), and in the app's own layout, such
 * as the database being down while checking the session. Errors in app pages are caught by
 * `(app)/error.tsx`, which keeps the header.
 */
export default function RootError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorFallback error={error} retry={retry} main />;
}
