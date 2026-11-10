"use client";

import { MessagePage } from "@/components/common/message-page";
import { Button } from "@/components/ui/button";
import { referenceText } from "@/lib/errors/present";

/**
 * The digest Next.js gives a server error, which `onRequestError` logged with the details. A
 * value thrown in a Client Component is passed through as-is and may not be an Error at all.
 */
function digestOf(error: unknown): string | undefined {
  return typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof error.digest === "string"
    ? error.digest
    : undefined;
}

/**
 * What an `error.tsx` boundary shows: a plain message, the reference support needs to find the
 * log entry, and Try again, which re-fetches and re-renders the failed segment (`retry`).
 */
export function ErrorFallback({
  error,
  retry,
  main = false,
}: {
  error: unknown;
  retry: () => void;
  main?: boolean;
}) {
  const digest = digestOf(error);
  return (
    <MessagePage
      main={main}
      title="Something went wrong"
      description={
        <>
          This page could not be loaded. Try again, and if it keeps happening,
          contact support
          {digest ? (
            <>
              {" "}
              and quote this reference.
              <span className="mt-2 block font-medium text-foreground select-all">
                {referenceText(digest)}
              </span>
            </>
          ) : (
            "."
          )}
        </>
      }
      action={<Button onClick={() => retry()}>Try again</Button>}
    />
  );
}
