"use client";

import { MessageSquareDotIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import {
  DataTable,
  type DataTableColumn,
  DataTableToolbar,
  filterBy,
  filtersFrom,
  type SortingState,
  TwoLineCell,
} from "@/components/common/data-table";
import { DeadlineLabel } from "@/components/common/deadline-label";
import {
  type FilterOption,
  FilterSelect,
} from "@/components/common/filter-select";
import { StatusBadge } from "@/components/common/status-badge";
import { Badge } from "@/components/ui/badge";
import type { InboxRow } from "@/data/worksheets";
import { formatDate } from "@/lib/domain/deadline";
import { AWAITING_REVIEW, OFFICER_EDITABLE } from "@/lib/domain/status";

const OFFICER_FILTERS: FilterOption[] = [
  { value: "all", label: "All statuses" },
  { value: "returned", label: "Returned" },
  { value: "draft", label: "Draft" },
  { value: "awaiting", label: "Awaiting review" },
  { value: "decided", label: "Approved / closed" },
];
const REVIEW_FILTERS: FilterOption[] = [
  { value: "all", label: "All statuses" },
  { value: "awaiting", label: "Awaiting review" },
  { value: "returned", label: "Returned" },
  { value: "decided", label: "Approved / closed" },
];
const DEADLINE_FILTERS: FilterOption[] = [
  { value: "all", label: "All deadlines" },
  { value: "week", label: "Due this week" },
  { value: "overdue", label: "Overdue" },
];

type Sort = { label: string; sorting: SortingState };
const SORTS: Record<string, Sort> = {
  urgency: {
    label: "Earliest deadline",
    sorting: [{ id: "deadline", desc: false }],
  },
  latest: {
    label: "Latest deadline",
    sorting: [{ id: "deadline", desc: true }],
  },
  newest: { label: "Newest first", sorting: [{ id: "submitted", desc: true }] },
  oldest_submitted: {
    label: "Oldest submitted",
    sorting: [{ id: "submitted", desc: false }],
  },
  name: {
    label: "Request name",
    sorting: [
      { id: "request", desc: false },
      { id: "project", desc: false },
    ],
  },
};
const OFFICER_SORTS = ["urgency", "latest", "oldest_submitted", "name"];
const REVIEW_SORTS = ["newest", "oldest_submitted", "urgency", "name"];
const sortOptions = (keys: string[]) =>
  keys.map((value) => ({ value, label: SORTS[value].label }));

/** 3.1 / 4.1 status buckets. */
function matchesStatus(i: InboxRow, bucket: string): boolean {
  if (bucket === "awaiting") return AWAITING_REVIEW.includes(i.status);
  if (bucket === "decided")
    return (
      !AWAITING_REVIEW.includes(i.status) &&
      !(OFFICER_EDITABLE.includes(i.status) && !i.deadlinePassed)
    );
  return i.status === bucket;
}

const columns: DataTableColumn<InboxRow>[] = [
  {
    id: "request",
    accessorKey: "requestName",
    header: "Request",
    sortFn: "alphanumeric",
    cell: ({ row: { original: i } }) => (
      <TwoLineCell
        title={
          <span className="flex items-center gap-2">
            {i.requestName}
            {i.unreadRemarks > 0 && (
              <Badge className="gap-1 bg-primary/15 text-primary">
                <MessageSquareDotIcon className="size-3" />
                New remark
              </Badge>
            )}
          </span>
        }
        detail={i.templateName}
      />
    ),
  },
  { id: "officer", accessorKey: "officerName", header: "Officer" },
  {
    id: "project",
    accessorFn: (i) => i.project ?? "",
    header: "Project",
    sortFn: "alphanumeric",
    cell: ({ row: { original: i } }) => (
      <TwoLineCell
        strong={false}
        title={i.project ?? "Not set yet"}
        detail={i.department}
      />
    ),
  },
  {
    id: "status",
    accessorKey: "status",
    header: "Status",
    enableGlobalFilter: false,
    filterFn: filterBy(matchesStatus),
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
  {
    id: "submitted",
    accessorFn: (i) => i.lastSubmittedAt?.getTime(),
    header: "Submitted",
    sortFn: "basic",
    sortUndefined: "last",
    enableGlobalFilter: false,
    cell: ({ row: { original: i } }) =>
      i.lastSubmittedAt ? formatDate(i.lastSubmittedAt) : "—",
  },
  {
    id: "deadline",
    accessorFn: (i) => i.deadlineAt.getTime(),
    header: "Deadline",
    sortFn: "basic",
    enableGlobalFilter: false,
    filterFn: filterBy((i, v) =>
      v === "week" ? !i.deadlinePassed && i.daysLeft <= 7 : i.deadlinePassed,
    ),
    cell: ({ row: { original: i } }) => (
      <DeadlineLabel date={i.deadlineDate} deadlineAt={i.deadlineAt} />
    ),
  },
  // Hidden helpers: searchable department, filterable request.
  { id: "department", accessorFn: (i) => i.department ?? "" },
  {
    id: "requestRef",
    accessorKey: "requestRef",
    enableGlobalFilter: false,
    filterFn: filterBy((i, v) => i.requestRef === v),
  },
];

/** 3.1 Officer inbox and 4.1 AO review queue. */
export function InboxTable({
  items,
  mode,
}: {
  items: InboxRow[];
  mode: "officer" | "review";
}) {
  const router = useRouter();
  const sortKeys = mode === "officer" ? OFFICER_SORTS : REVIEW_SORTS;
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [deadline, setDeadline] = useState("all");
  const [request, setRequest] = useState("all");
  const [sort, setSort] = useState(sortKeys[0]);

  const requestOptions = useMemo(
    () => [
      { value: "all", label: "All requests" },
      ...[...new Map(items.map((i) => [i.requestRef, i.requestName]))].map(
        ([value, label]) => ({ value, label }),
      ),
    ],
    [items],
  );

  const base = mode === "officer" ? "/worksheets" : "/reviews";

  return (
    <section className="flex flex-col gap-3">
      <DataTableToolbar
        search={search}
        onSearchChange={setSearch}
        placeholder={
          mode === "officer"
            ? "Search by request name or project"
            : "Search request, officer or project"
        }
        onReset={() => {
          setSearch("");
          setStatus("all");
          setDeadline("all");
          setRequest("all");
          setSort(sortKeys[0]);
        }}
      >
        <FilterSelect
          value={status}
          onChange={setStatus}
          options={mode === "officer" ? OFFICER_FILTERS : REVIEW_FILTERS}
          label="Status"
        />
        {mode === "review" && (
          <FilterSelect
            value={request}
            onChange={setRequest}
            options={requestOptions}
            label="Request"
          />
        )}
        <FilterSelect
          value={deadline}
          onChange={setDeadline}
          options={DEADLINE_FILTERS}
          label="Deadline"
        />
        <FilterSelect
          value={sort}
          onChange={setSort}
          options={sortOptions(sortKeys)}
          label="Sort"
        />
      </DataTableToolbar>
      <DataTable
        columns={columns}
        data={items}
        getRowId={(i) => i.id}
        search={search}
        columnFilters={filtersFrom({ status, deadline, requestRef: request })}
        sorting={SORTS[sort].sorting}
        hiddenColumns={
          mode === "officer"
            ? ["officer", "submitted", "department", "requestRef"]
            : ["department", "requestRef"]
        }
        onRowClick={(i) => router.push(`${base}/${i.id}`)}
        emptyMessage={
          items.length === 0
            ? mode === "officer"
              ? "Nothing assigned to you yet."
              : "Nothing has been submitted to you yet."
            : "Nothing matches these filters."
        }
        noun="worksheets"
      />
    </section>
  );
}
