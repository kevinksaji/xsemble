import { CombineIcon } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

/** The app name and logo mark, as a ghost button link so it gets the same hover and focus states. */
export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Button
      variant="ghost"
      className="h-auto gap-2.5 px-1.5 py-1"
      render={<Link href={href} aria-label="xSemble home" />}
      nativeButton={false}
    >
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <CombineIcon className="size-5" />
      </span>
      <span className="font-semibold">xSemble</span>
    </Button>
  );
}
