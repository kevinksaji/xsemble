"use client";

import { ErrorFallback } from "@/components/common/error-fallback";

/** An unexpected error in an app page: shown under the header, so navigation still works. */
export default function AppError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorFallback error={error} retry={retry} />;
}
