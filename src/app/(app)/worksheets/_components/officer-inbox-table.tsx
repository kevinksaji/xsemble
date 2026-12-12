"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  DataTable,
  DataTableToolbar,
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

const STATUS_FILTERS: FilterOption[] = [
  { value: "all", label: "All statuses" },
  { value: "returned", label: "Returned" },
  { value: "draft", label: "Draft" },
  { value: "in_review", label: "In review" },
  { value: "finished", label: "Approved / closed" },
];

const SORT_KEYS: SortKey[] = ["urgency", "latest", "oldest_submitted", "name"];

/** 3.1 status buckets: by status, or finished (approved, auto-approved, not submitted). */
function matchesStatus(i: InboxRow, bucket: string): boolean {
  return bucket === "finished" ? isFinished(i.status) : i.status === bucket;
}

const columns = [
  requestColumn,
  projectColumn,
  statusColumn(matchesStatus),
  approvalColumn,
  deadlineColumn,
  departmentColumn,
  submittedColumn,
];

/** 3.1 — the officer's worksheets, one per request, with where each is in its approval chain. */
export function OfficerInboxTable({ items }: { items: InboxRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [deadline, setDeadline] = useState("all");
  const [sort, setSort] = useState<SortKey>(SORT_KEYS[0]);

  return (
    <section className="flex flex-col gap-3">
      <DataTableToolbar
        search={search}
        onSearchChange={setSearch}
        placeholder="Search by request name or project"
        onReset={() => {
          setSearch("");
          setStatus("all");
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
        columnFilters={filtersFrom({ status, deadline })}
        sorting={SORTS[sort].sorting}
        hiddenColumns={["department", "submitted"]}
        onRowClick={(i) => router.push(`/worksheets/${i.id}`)}
        emptyMessage={
          items.length === 0
            ? "Nothing assigned to you yet."
            : "Nothing matches these filters."
        }
        noun="worksheets"
      />
    </section>
  );
}
