import type { ReactNode } from "react";

import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";

/** A label on the left and its value on the right (shadcn Item): summaries and confirmations. */
export function KeyValueItem({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <Item size="xs">
      <ItemContent>
        <ItemDescription>{label}</ItemDescription>
      </ItemContent>
      <ItemActions className="min-w-0">
        <ItemTitle className="truncate">{children}</ItemTitle>
      </ItemActions>
    </Item>
  );
}

/** One outlined fact, label above value (shadcn Item), for a row of key details. */
export function FactItem({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <Item variant="outline" size="sm">
      <ItemContent>
        <ItemDescription>{label}</ItemDescription>
        <ItemTitle>{children}</ItemTitle>
      </ItemContent>
    </Item>
  );
}
