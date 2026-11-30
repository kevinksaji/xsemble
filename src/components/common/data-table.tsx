"use client";

import {
  type ColumnDef,
  columnFilteringFeature,
  type ColumnFiltersState,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  type RowData,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  type SortingState,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { Fragment, type ReactNode } from "react";

import { PaginationBar } from "@/components/common/pagination-bar";
import { SearchInput } from "@/components/common/search-input";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PAGE_SIZE } from "@/lib/pagination";
import { cn } from "@/lib/utils";

declare module "@tanstack/table-core" {
  // Per-column classes for header and body cells (alignment, width, wrapping).
  // Type parameters must match TanStack's declaration for the merge, even though unused.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TFeatures, TData, TValue> {
    className?: string;
    /** Number column: right-aligned (header and cells) with tabular figures. */
    numeric?: boolean;
  }
}

const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
});

export type DataTableColumn<TData extends RowData> = ColumnDef<
  typeof features,
  TData
>;
export type { ColumnFiltersState, SortingState };

/** A column filter from a plain predicate over the row and the filter value. */
export function filterBy<TData extends RowData>(
  predicate: (row: TData, value: string) => boolean,
): NonNullable<DataTableColumn<TData>["filterFn"]> {
  return (row, _columnId, value) => predicate(row.original, String(value));
}

/** Turns `{ columnId: value }` into column-filter state, skipping "all". */
export function filtersFrom(
  values: Record<string, string>,
): ColumnFiltersState {
  return Object.entries(values)
    .filter(([, value]) => value && value !== "all")
    .map(([id, value]) => ({ id, value }));
}

/** shadcn data-table toolbar: search box, filter controls and Reset. */
export function DataTableToolbar({
  search,
  onSearchChange,
  placeholder,
  onReset,
  children,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  placeholder: string;
  onReset?: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchInput
        value={search}
        onChange={onSearchChange}
        placeholder={placeholder}
      />
      {children}
      {onReset && (
        <Button variant="ghost" onClick={onReset}>
          Reset
        </Button>
      )}
    </div>
  );
}

/**
 * shadcn "Data Table" recipe: shadcn Table + TanStack Table. Column definitions describe
 * headers, cells, filtering and sorting; the caller owns search / filter / sort state.
 *
 * With `groupBy`, a full-width header row (the group's name and how many rows it has) starts
 * each group. Sort by the grouping column first so a group's rows sit together.
 */
export function DataTable<TData extends RowData>({
  columns,
  data,
  getRowId,
  search = "",
  columnFilters = NO_FILTERS,
  sorting = NO_SORTING,
  hiddenColumns = NO_COLUMNS,
  onRowClick,
  rowClassName,
  emptyMessage = "No results.",
  noun = "rows",
  paginated = true,
  groupBy,
  className,
}: {
  columns: DataTableColumn<TData>[];
  data: TData[];
  getRowId: (row: TData) => string;
  /** Case-insensitive search across columns that have string or number values. */
  search?: string;
  columnFilters?: ColumnFiltersState;
  sorting?: SortingState;
  /** Helper columns used only for filtering / sorting. */
  hiddenColumns?: string[];
  onRowClick?: (row: TData) => void;
  rowClassName?: (row: TData) => string | undefined;
  emptyMessage?: ReactNode;
  /** Plural noun for the footer count: "1–10 of 23 requests". */
  noun?: string;
  /** False when the server pages the data (audit); then no footer is rendered. */
  paginated?: boolean;
  /** The group a row belongs to, shown as a header row above the group. */
  groupBy?: (row: TData) => string;
  className?: string;
}) {
  const table = useTable({
    features,
    columns,
    data,
    initialState: { pagination: { pageIndex: 0, pageSize: PAGE_SIZE } },
    // Server-paged data (audit) arrives as the page to show, so the table must not slice it.
    manualPagination: !paginated,
    getRowId,
    globalFilterFn: "includesString",
    state: {
      globalFilter: search,
      columnFilters,
      sorting,
      columnVisibility: Object.fromEntries(
        hiddenColumns.map((id) => [id, false]),
      ),
    },
  });
  const rows = table.getRowModel().rows;
  const { pageIndex, pageSize } = table.state.pagination;
  const filteredRows = table.getPrePaginatedRowModel().rows;
  const filteredTotal = filteredRows.length;
  const groupSizes = new Map<string, number>();
  if (groupBy)
    for (const row of filteredRows) {
      const group = groupBy(row.original);
      groupSizes.set(group, (groupSizes.get(group) ?? 0) + 1);
    }
  const columnCount = table.getVisibleLeafColumns().length;

  return (
    <div className="flex flex-col gap-2">
      <div
        className={cn("overflow-hidden rounded-lg border bg-card", className)}
      >
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className={columnClass(header.column.columnDef.meta)}
                  >
                    {header.isPlaceholder ? null : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columnCount}
                  className="p-0 whitespace-normal"
                >
                  <Empty className="h-24 p-6 md:p-6">
                    <EmptyHeader>
                      <EmptyDescription>{emptyMessage}</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row, index) => {
                const group = groupBy?.(row.original);
                const startsGroup =
                  group !== undefined &&
                  (index === 0 ||
                    groupBy?.(rows[index - 1].original) !== group);
                return (
                  <Fragment key={row.id}>
                    {startsGroup && (
                      <TableRow className="bg-muted/50 hover:bg-muted/50">
                        <TableCell
                          colSpan={columnCount}
                          className="font-medium"
                        >
                          {group}{" "}
                          <span className="font-normal text-muted-foreground">
                            ({groupSizes.get(group)})
                          </span>
                        </TableCell>
                      </TableRow>
                    )}
                    <TableRow
                      className={cn(
                        onRowClick && "cursor-pointer",
                        rowClassName?.(row.original),
                      )}
                      onClick={
                        onRowClick ? () => onRowClick(row.original) : undefined
                      }
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell
                          key={cell.id}
                          className={columnClass(cell.column.columnDef.meta)}
                        >
                          <table.FlexRender cell={cell} />
                        </TableCell>
                      ))}
                    </TableRow>
                  </Fragment>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
      {paginated && (
        <PaginationBar
          page={pageIndex + 1}
          pages={Math.max(1, table.getPageCount())}
          total={data.length}
          filteredTotal={filteredTotal}
          pageSize={pageSize}
          noun={noun}
          onPageChange={(page) => table.setPageIndex(page - 1)}
        />
      )}
    </div>
  );
}

const NO_FILTERS: ColumnFiltersState = [];
const NO_SORTING: SortingState = [];
const NO_COLUMNS: string[] = [];

function columnClass(
  meta: { className?: string; numeric?: boolean } | undefined,
) {
  return cn(meta?.numeric && "text-right tabular-nums", meta?.className);
}

/** The standard two-line cell: a primary line with a muted detail line under it. */
export function TwoLineCell({
  title,
  detail,
  strong = true,
}: {
  title: ReactNode;
  detail?: ReactNode;
  /** Bold title: only for the first (identity) column of a table. */
  strong?: boolean;
}) {
  return (
    <div className="flex flex-col">
      <span className={cn(strong && "font-medium")}>{title}</span>
      {detail ? (
        <span className="text-xs text-muted-foreground">{detail}</span>
      ) : null}
    </div>
  );
}
