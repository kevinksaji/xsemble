import type { ReactNode } from "react";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

/**
 * A centred full-page message (not found, forbidden, error) with an action beneath it. Not a
 * landmark itself: inside the app it sits in the layout's `<main>`; the root-level pages, which
 * have no layout around them, pass `main`.
 */
export function MessagePage({
  title,
  description,
  action,
  main = false,
}: {
  title: ReactNode;
  description: ReactNode;
  action: ReactNode;
  /** Render as the page's `<main>` (root-level pages outside the app layout). */
  main?: boolean;
}) {
  const Root = main ? "main" : "div";
  return (
    <Root className="flex flex-1 items-center justify-center p-6">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <h1>{title}</h1>
          </EmptyTitle>
          <EmptyDescription>{description}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>{action}</EmptyContent>
      </Empty>
    </Root>
  );
}
