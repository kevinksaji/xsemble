"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import {
  DataTable,
  type DataTableColumn,
  DataTableToolbar,
  filterBy,
  filtersFrom,
} from "@/components/common/data-table";
import { ErrorSummary } from "@/components/common/error-summary";
import {
  type FilterOption,
  FilterSelect,
} from "@/components/common/filter-select";
import {
  approvalColumn,
  DEADLINE_FILTERS,
  deadlineColumn,
  departmentColumn,
  officerColumn,
  projectColumn,
  requestColumn,
  type SortKey,
  sortOptions,
  SORTS,
  statusColumn,
  submittedColumn,
} from "@/components/worksheet/inbox-columns";
import type { InboxRow } from "@/data/worksheets";
import { isFinished } from "@/lib/domain/review";
import { errorMessage } from "@/lib/errors/catalog";

import {
  BulkApproveBar,
  type BulkApproveResult,
  worksheets,
} from "./bulk-approve-bar";
import { isAwaitingMe } from "./queue-rules";

const STATUS_FILTERS: FilterOption[] = [
  { value: "all", label: "All statuses" },
  { value: "mine", label: "Awaiting you" },
  { value: "others", label: "With other levels" },
  { value: "returned", label: "Returned to officer" },
  { value: "finished", label: "Approved / closed" },
];

const SORT_KEYS: SortKey[] = ["newest", "oldest_submitted", "urgency", "name"];

/** 4.1 status buckets, from the viewer's level in each chain. */
function matchesStatus(i: InboxRow, bucket: string): boolean {
  switch (bucket) {
    case "mine":
      return isAwaitingMe(i);
    case "others":
      return i.status === "in_review" && !isAwaitingMe(i);
    case "finished":
      return isFinished(i.status);
    default:
      return i.status === bucket;
  }
}

/** Hidden: groups the queue by template, and filters it to one. */
const templateColumn: DataTableColumn<InboxRow> = {
  id: "template",
  accessorKey: "templateName",
  sortFn: "alphanumeric",
  enableGlobalFilter: false,
  filterFn: filterBy((i, v) => i.templateName === v),
};

const columns = [
  templateColumn,
  requestColumn,
  officerColumn,
  projectColumn,
  statusColumn(matchesStatus),
  approvalColumn,
  submittedColumn,
  deadlineColumn,
  departmentColumn,
];

/**
 * 4.1 — every submitted worksheet the viewer approves at some level, grouped by template, with
 * where each is in its approval chain. "Awaiting you" are the ones at the viewer's level now.
 * 4.4 — those can be ticked and approved together. Changing the search, a filter or the sort
 * clears the selection, so a worksheet the viewer can no longer see is never approved.
 */
export function ReviewQueueTable({ items }: { items: InboxRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [template, setTemplate] = useState("all");
  const [deadline, setDeadline] = useState("all");
  const [sort, setSort] = useState<SortKey>(SORT_KEYS[0]);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [result, setResult] = useState<{
    approved: number;
    skipped: string[];
    key: number;
  } | null>(null);

  // Only worksheets still awaiting the viewer stay selected, e.g. after the list refreshes.
  const awaiting = useMemo(
    () => new Map(items.filter(isAwaitingMe).map((i) => [i.id, i])),
    [items],
  );
  const selectedRows = [...ticked].flatMap((id) => awaiting.get(id) ?? []);
  const selected = new Set(selectedRows.map((i) => i.id));

  /** A setter that also clears the selection. */
  const clearing =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setTicked(new Set());
    };

  /** 4.4 — all approved: the toast says so. Some skipped: list them, with why, above the list. */
  const reportResult = ({ approved, skipped }: BulkApproveResult) => {
    setTicked(new Set());
    if (skipped.length === 0) return setResult(null);
    const byId = new Map(items.map((i) => [i.id, i]));
    setResult({
      approved: approved.length,
      skipped: skipped.map(({ id, code }) => {
        const row = byId.get(id);
        const which = row ? `${row.officerName}, ${row.requestName}: ` : "";
        return `${which}${errorMessage(code)}`;
      }),
      key: Date.now(),
    });
  };

  const templateOptions = useMemo(
    () => [
      { value: "all", label: "All templates" },
      ...[...new Set(items.map((i) => i.templateName))]
        .sort((a, b) => a.localeCompare(b))
        .map((name) => ({ value: name, label: name })),
    ],
    [items],
  );

  return (
    <section className="flex flex-col gap-3">
      {result && (
        <ErrorSummary
          tone="warning"
          title={`${
            result.approved > 0
              ? `Approved ${worksheets(result.approved)}.`
              : "No worksheets were approved."
          } ${result.skipped.length} could not be approved.`}
          problems={result.skipped}
          focusKey={result.key}
        />
      )}
      <DataTableToolbar
        search={search}
        onSearchChange={clearing(setSearch)}
        placeholder="Search request, officer or project"
        onReset={() => {
          setSearch("");
          setStatus("all");
          setTemplate("all");
          setDeadline("all");
          setSort(SORT_KEYS[0]);
          setTicked(new Set());
        }}
      >
        <FilterSelect
          value={status}
          onChange={clearing(setStatus)}
          options={STATUS_FILTERS}
          label="Status"
        />
        <FilterSelect
          value={template}
          onChange={clearing(setTemplate)}
          options={templateOptions}
          label="Template"
        />
        <FilterSelect
          value={deadline}
          onChange={clearing(setDeadline)}
          options={DEADLINE_FILTERS}
          label="Deadline"
        />
        <FilterSelect
          value={sort}
          onChange={clearing((v: string) => setSort(v as SortKey))}
          options={sortOptions(SORT_KEYS)}
          label="Sort"
        />
      </DataTableToolbar>
      <DataTable
        columns={columns}
        data={items}
        getRowId={(i) => i.id}
        search={search}
        columnFilters={filtersFrom({ status, template, deadline })}
        // Grouped by template, then in the chosen order within each template.
        sorting={[{ id: "template", desc: false }, ...SORTS[sort].sorting]}
        groupBy={(i) => i.templateName}
        hiddenColumns={["template", "department"]}
        onRowClick={(i) => router.push(`/reviews/${i.id}`)}
        emptyMessage={
          items.length === 0
            ? "Nothing has been submitted to you yet."
            : "Nothing matches these filters."
        }
        noun="worksheets"
        selection={{
          selected,
          onChange: setTicked,
          canSelect: isAwaitingMe,
          label: (i) => `Select ${i.officerName}'s ${i.requestName} worksheet`,
          allLabel: "Select every worksheet awaiting you",
          groupLabel: (name) => `Select every ${name} worksheet awaiting you`,
        }}
      />
      <BulkApproveBar
        rows={selectedRows}
        onClear={() => setTicked(new Set())}
        onDone={reportResult}
      />
    </section>
  );
}
