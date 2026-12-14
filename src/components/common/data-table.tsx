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
  rowExpandingFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  type SortingState,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { ChevronRightIcon } from "lucide-react";
import { type ReactNode, useId } from "react";

import { PaginationBar } from "@/components/common/pagination-bar";
import { SearchInput } from "@/components/common/search-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  rowExpandingFeature,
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

/**
 * Row selection (shadcn Data Table recipe): a leading checkbox column, owned by the caller. Only
 * rows passing `canSelect` get a box; the header box selects or clears every selectable row that
 * the search and filters leave visible.
 */
export type RowSelection<TData> = {
  selected: ReadonlySet<string>;
  onChange: (next: ReadonlySet<string>) => void;
  canSelect: (row: TData) => boolean;
  /** Accessible name of a row's box: "Select Aisha Rahman's worksheet". */
  label: (row: TData) => string;
  /** Accessible name of the header box: "Select every worksheet awaiting you". */
  allLabel: string;
};

/**
 * Row expansion (TanStack's row-expanding feature): a leading chevron button opens a full-width
 * row under the row with `render`'s content. Only rows passing `canExpand` get a button; clicking
 * anywhere else on such a row also opens and closes it. The table keeps which rows are open.
 *
 * The detail is exactly as wide as the table's visible area and stays put if the table scrolls
 * sideways: wide content (a worksheet with many fields) scrolls inside its own frame instead of
 * widening the table, so the detail's buttons and the row's columns stay in view.
 */
export type RowExpansion<TData> = {
  canExpand: (row: TData) => boolean;
  render: (row: TData) => ReactNode;
  /** Accessible name of a row's button: "Show Aisha Rahman's worksheet". */
  label: (row: TData) => string;
};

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
 * With `selection`, a leading checkbox column selects rows (see `RowSelection`); with
 * `expansion`, a chevron column after it opens a row's detail under it (see `RowExpansion`).
 *
 * `variant="flush"` is for a table that fills a shadcn `Card`: no frame of its own, small uppercase
 * column headings, and its outer cells padded to the card's spacing so they line up with the card's
 * header.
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
  selection,
  expansion,
  variant = "bordered",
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
  /** Not with `expansion`: there a click opens the row's detail. */
  onRowClick?: (row: TData) => void;
  rowClassName?: (row: TData) => string | undefined;
  emptyMessage?: ReactNode;
  /** Plural noun for the footer count: "1–10 of 23 requests". */
  noun?: string;
  /** False when the server pages the data (audit); then no footer is rendered. */
  paginated?: boolean;
  selection?: RowSelection<TData>;
  expansion?: RowExpansion<TData>;
  variant?: "bordered" | "flush";
}) {
  const detailId = useId();
  const table = useTable({
    features,
    columns,
    data,
    initialState: {
      pagination: { pageIndex: 0, pageSize: PAGE_SIZE },
      expanded: {},
    },
    // Server-paged data (audit) arrives as the page to show.
    manualPagination: !paginated,
    getRowId,
    getRowCanExpand: (row) => expansion?.canExpand(row.original) ?? false,
    // A refresh (after an approval) or a new search keeps open rows open while they are listed.
    autoResetExpanded: false,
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
  const filteredTotal = table.getPrePaginatedRowModel().rows.length;
  const columnCount =
    table.getVisibleLeafColumns().length +
    (selection ? 1 : 0) +
    (expansion ? 1 : 0);

  /** Selects or clears every selectable row the search and filters leave visible. */
  const selectableIds = selection
    ? table
        .getPrePaginatedRowModel()
        .rows.filter((r) => selection.canSelect(r.original))
        .map((r) => r.id)
    : [];
  const selectAllBox = (ids: string[]) =>
    selection && ids.length > 0 ? (
      <Checkbox
        aria-label={selection.allLabel}
        checked={ids.every((id) => selection.selected.has(id))}
        onCheckedChange={(checked) => {
          const next = new Set(selection.selected);
          for (const id of ids) {
            if (checked) next.add(id);
            else next.delete(id);
          }
          selection.onChange(next);
        }}
      />
    ) : null;

  const renderRow = (row: (typeof rows)[number]) => {
    const expandable = row.getCanExpand();
    const expanded = expandable && row.getIsExpanded();
    const onClick = expandable
      ? row.getToggleExpandedHandler()
      : onRowClick && (() => onRowClick(row.original));
    const detail = `${detailId}-${row.id}`;
    return [
      <TableRow
        key={row.id}
        data-state={expanded ? "open" : undefined}
        className={cn(
          onClick && "cursor-pointer",
          expanded && "border-b-0",
          rowClassName?.(row.original),
        )}
        onClick={onClick}
      >
        {selection && (
          // The box's own cell: a click here never opens the row.
          <TableCell className="w-8" onClick={(e) => e.stopPropagation()}>
            {selection.canSelect(row.original) && (
              <Checkbox
                aria-label={selection.label(row.original)}
                checked={selection.selected.has(row.id)}
                onCheckedChange={(checked) => {
                  const next = new Set(selection.selected);
                  if (checked) next.add(row.id);
                  else next.delete(row.id);
                  selection.onChange(next);
                }}
              />
            )}
          </TableCell>
        )}
        {expansion && (
          // The button's own cell: its click is not also the row's.
          <TableCell className="w-8" onClick={(e) => e.stopPropagation()}>
            {expandable && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={expansion.label(row.original)}
                aria-expanded={expanded}
                aria-controls={expanded ? detail : undefined}
                onClick={row.getToggleExpandedHandler()}
              >
                <ChevronRightIcon
                  aria-hidden
                  className={cn(
                    "transition-transform",
                    expanded && "rotate-90",
                  )}
                />
              </Button>
            )}
          </TableCell>
        )}
        {row.getVisibleCells().map((cell) => (
          <TableCell
            key={cell.id}
            className={columnClass(cell.column.columnDef.meta)}
          >
            <table.FlexRender cell={cell} />
          </TableCell>
        ))}
      </TableRow>,
      expanded && expansion && (
        // Tinted like its open row (shadcn's `has-aria-expanded` style), so the two read as one.
        <TableRow
          key={`${row.id}-detail`}
          id={detail}
          className="bg-muted/50 hover:bg-muted/50"
        >
          <TableCell colSpan={columnCount} className="whitespace-normal">
            {/* Pinned to the frame's visible width (the frame is a size container), less the
                cell's own padding on each side. */}
            <div className="sticky left-(--detail-inset) w-[calc(100cqw-2*var(--detail-inset))] min-w-0">
              {expansion.render(row.original)}
            </div>
          </TableCell>
        </TableRow>
      ),
    ];
  };

  return (
    <div className="flex flex-col gap-2">
      <div
        className={cn(
          VARIANT_CLASSES[variant].frame,
          expansion && ["@container", VARIANT_CLASSES[variant].detailInset],
        )}
      >
        <Table>
          <TableHeader className={VARIANT_CLASSES[variant].header}>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {selection && (
                  <TableHead className="w-8">
                    {selectAllBox(selectableIds)}
                  </TableHead>
                )}
                {expansion && (
                  <TableHead className="w-8">
                    <span className="sr-only">Details</span>
                  </TableHead>
                )}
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
          {rows.length === 0 ? (
            <TableBody>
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
            </TableBody>
          ) : (
            <TableBody>{rows.map(renderRow)}</TableBody>
          )}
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

const VARIANT_CLASSES = {
  bordered: {
    frame: "overflow-hidden rounded-lg border bg-card",
    header: "",
    // A cell's own padding (shadcn `TableCell` is `p-2`).
    detailInset: "[--detail-inset:--spacing(2)]",
  },
  flush: {
    frame:
      "border-t [&_tr>*:first-child]:pl-(--card-spacing) [&_tr>*:last-child]:pr-(--card-spacing)",
    header:
      "[&_th]:text-xs [&_th]:font-medium [&_th]:tracking-wide [&_th]:text-muted-foreground [&_th]:uppercase",
    // The outer cells' padding above: the detail cell is both first and last.
    detailInset: "[--detail-inset:var(--card-spacing)]",
  },
} as const;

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
