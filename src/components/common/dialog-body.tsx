import type { ReactNode } from "react";

import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

/**
 * The scrolling middle of a tall dialog (shadcn ScrollArea), so its header and footer stay in
 * view. Use it between `DialogHeader` and `DialogFooter`, in a `DialogContent` that is
 * `flex max-h-[90vh] flex-col`.
 */
export function DialogBody({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <ScrollArea className="-mx-4 min-h-0 flex-1">
      <div className={cn("flex flex-col gap-4 px-4", className)}>
        {children}
      </div>
    </ScrollArea>
  );
}
