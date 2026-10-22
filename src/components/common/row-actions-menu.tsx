"use client";

import { MoreHorizontalIcon } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type RowAction = {
  label: string;
  icon?: ReactNode;
  /** In-app navigation. */
  href?: string;
  /** Plain link for file downloads and other non-page URLs. */
  downloadHref?: string;
  onClick?: () => void;
  destructive?: boolean;
  /** Draws a separator above this item. */
  separated?: boolean;
};

/** The one row-actions control for every table: a "⋯" dropdown per row. */
export function RowActionsMenu({
  label,
  actions,
  disabled,
}: {
  /** Accessible name, e.g. "Actions for Budget Q3". */
  label: string;
  actions: RowAction[];
  disabled?: boolean;
}) {
  if (actions.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            disabled={disabled}
          />
        }
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {actions.map((a) => (
          <Fragment key={a.label}>
            {a.separated && <DropdownMenuSeparator />}
            <DropdownMenuItem
              variant={a.destructive ? "destructive" : undefined}
              onClick={a.onClick}
              render={
                a.href ? (
                  <Link href={a.href} />
                ) : a.downloadHref ? (
                  <a href={a.downloadHref} />
                ) : undefined
              }
            >
              {a.icon}
              {a.label}
            </DropdownMenuItem>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
