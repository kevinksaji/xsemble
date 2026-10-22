import type { ComponentProps } from "react";

import { ItemGroup } from "@/components/ui/item";
import { cn } from "@/lib/utils";

/** A bordered, divided list of shadcn Items (use `ItemSeparator` between them). */
export function ItemList({
  className,
  ...props
}: ComponentProps<typeof ItemGroup>) {
  return (
    <ItemGroup
      className={cn("gap-0 rounded-lg border bg-card", className)}
      {...props}
    />
  );
}
