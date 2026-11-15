import type { ReactNode } from "react";

import { Item, ItemDescription, ItemTitle } from "@/components/ui/item";
import { cn } from "@/lib/utils";

/**
 * Label–value rows, one under another, as a description list (`<dl>`) so assistive technology
 * reads each label with its value. Holds `KeyValueItem`s: summaries and confirmations.
 */
export function KeyValueList({ children }: { children: ReactNode }) {
  return <dl className="flex w-full flex-col gap-2">{children}</dl>;
}

/**
 * A label on the left and its value on the right (shadcn Item), inside a `KeyValueList`. The Item
 * is the `<div>` that groups one `<dt>` (label) with its `<dd>` (value), which HTML allows in a `<dl>`.
 */
export function KeyValueItem({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <Item size="xs">
      <dt className="flex-1">
        <ItemDescription>{label}</ItemDescription>
      </dt>
      <dd className="min-w-0">
        <ItemTitle className="truncate">{children}</ItemTitle>
      </dd>
    </Item>
  );
}

/**
 * A row of key details, as a description list (`<dl>`) so assistive technology reads each label
 * with its value. Holds `FactItem`s; a grid by default.
 */
export function FactList({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <dl className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3", className)}>
      {children}
    </dl>
  );
}

/**
 * One outlined fact, label above value (shadcn Item), inside a `FactList`. The Item is the
 * `<div>` that groups one `<dt>` (label) with its `<dd>` (value), which HTML allows in a `<dl>`.
 */
export function FactItem({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <Item variant="outline" size="sm" className="flex-col items-start gap-1">
      <dt>
        <ItemDescription>{label}</ItemDescription>
      </dt>
      <dd>
        <ItemTitle>{children}</ItemTitle>
      </dd>
    </Item>
  );
}
