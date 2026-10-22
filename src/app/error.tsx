"use client";

import { MessagePage } from "@/components/common/message-page";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <MessagePage
      title="Something went wrong"
      description={`Try again. If it keeps happening, share this reference with support: ${error.digest ?? "n/a"}`}
      action={<Button onClick={reset}>Try again</Button>}
    />
  );
}
