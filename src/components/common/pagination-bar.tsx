import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { PAGE_SIZE } from "@/lib/pagination";

type Navigation = {
  /** Client-paged tables change the page in place… */
  onPageChange?: (page: number) => void;
  /** …server-paged ones link to it. */
  hrefFor?: (page: number) => string;
};

/**
 * The one table footer (no `"use client"`: the server-rendered audit page passes `hrefFor`, and
 * the client `DataTable` passes `onPageChange`): "x–y of z" on the left, "Page n of m" with
 * Previous and Next on the right. A server-paged table links with the shadcn Pagination parts; a
 * client-paged one uses buttons, as in the shadcn data-table recipe. Nothing is shown when
 * everything fits on one page and nothing is filtered, as there is nothing to page through.
 * Pages are 1-based.
 */
export function PaginationBar({
  page,
  pages,
  total,
  filteredTotal = total,
  pageSize = PAGE_SIZE,
  noun = "rows",
  onPageChange,
  hrefFor,
}: Navigation & {
  page: number;
  pages: number;
  /** Rows before search / filters. */
  total: number;
  /** Rows after search / filters; defaults to `total`. */
  filteredTotal?: number;
  pageSize?: number;
  noun?: string;
}) {
  if (pages <= 1 && filteredTotal === total) return null;
  const from = filteredTotal === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, filteredTotal);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
      <span>
        {from}–{to} of {filteredTotal} {noun}
        {filteredTotal !== total && ` (filtered from ${total})`}
      </span>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <span>
            Page {page} of {pages}
          </span>
          {hrefFor ? (
            <Pagination className="mx-0 w-auto">
              <PaginationContent>
                {page > 1 && (
                  <PaginationItem>
                    <PaginationPrevious href={hrefFor(page - 1)} />
                  </PaginationItem>
                )}
                {page < pages && (
                  <PaginationItem>
                    <PaginationNext href={hrefFor(page + 1)} />
                  </PaginationItem>
                )}
              </PaginationContent>
            </Pagination>
          ) : (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => onPageChange?.(page - 1)}
              >
                <ChevronLeftIcon data-icon="inline-start" />
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pages}
                onClick={() => onPageChange?.(page + 1)}
              >
                Next
                <ChevronRightIcon data-icon="inline-end" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
