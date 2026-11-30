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

import { isAwaitingMe } from "./queue-rules";

const STATUS_FILTERS: FilterOption[] = [
  { value: "all", label: "All statuses" },
  { value: "mine", label: "Awaiting you" },
  { value: "others", label: "With other levels" },
  { value: "returned", label: "Returned to the officer" },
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
 */
export function ReviewQueueTable({ items }: { items: InboxRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [template, setTemplate] = useState("all");
  const [deadline, setDeadline] = useState("all");
  const [sort, setSort] = useState<SortKey>(SORT_KEYS[0]);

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
      <DataTableToolbar
        search={search}
        onSearchChange={setSearch}
        placeholder="Search request, officer or project"
        onReset={() => {
          setSearch("");
          setStatus("all");
          setTemplate("all");
          setDeadline("all");
          setSort(SORT_KEYS[0]);
        }}
      >
        <FilterSelect
          value={status}
          onChange={setStatus}
          options={STATUS_FILTERS}
          label="Status"
        />
        <FilterSelect
          value={template}
          onChange={setTemplate}
          options={templateOptions}
          label="Template"
        />
        <FilterSelect
          value={deadline}
          onChange={setDeadline}
          options={DEADLINE_FILTERS}
          label="Deadline"
        />
        <FilterSelect
          value={sort}
          onChange={(v) => setSort(v as SortKey)}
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
      />
    </section>
  );
}
