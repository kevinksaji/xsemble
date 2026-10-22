"use client";

import { DownloadIcon, EyeIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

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
import { FilterSelect } from "@/components/common/filter-select";
import { RowActionsMenu } from "@/components/common/row-actions-menu";
import { RequestStatusBadge } from "@/components/common/status-badge";
import { Progress, ProgressLabel } from "@/components/ui/progress";
import type { RequestProgress, RequestStatus } from "@/lib/domain/status";

export type RequestRow = {
  ref: string;
  name: string;
  templateName: string;
  deadlineDate: string;
  deadlineAt: Date;
  createdAt: Date;
  status: RequestStatus;
  progress: RequestProgress;
  deadlinePassed: boolean;
  daysLeft: number;
};

const STATUS_FILTERS = [
  { value: "all", label: "All statuses" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
  { value: "overdue", label: "Overdue" },
];
const DEADLINE_FILTERS = [
  { value: "all", label: "All deadlines" },
  { value: "week", label: "Due this week" },
  { value: "passed", label: "Deadline passed" },
];
const SORTS: Record<string, { label: string; sorting: SortingState }> = {
  oldest: {
    label: "Oldest first",
    sorting: [{ id: "createdAt", desc: false }],
  },
  newest: { label: "Newest first", sorting: [{ id: "createdAt", desc: true }] },
  deadline: {
    label: "Deadline soonest",
    sorting: [{ id: "deadline", desc: false }],
  },
  name: { label: "Request name", sorting: [{ id: "name", desc: false }] },
};
const SORT_OPTIONS = Object.entries(SORTS).map(([value, s]) => ({
  value,
  label: s.label,
}));

const columns: DataTableColumn<RequestRow>[] = [
  {
    id: "name",
    accessorKey: "name",
    header: "Request",
    sortFn: "alphanumeric",
    cell: ({ row: { original: r } }) => (
      <TwoLineCell
        title={
          <Link href={`/requests/${r.ref}`} className="hover:underline">
            {r.name}
          </Link>
        }
        detail={`${r.progress.total} officer${r.progress.total === 1 ? "" : "s"}`}
      />
    ),
  },
  {
    id: "status",
    accessorKey: "status",
    header: "Status",
    enableGlobalFilter: false,
    filterFn: filterBy((r, v) => r.status === v),
    cell: ({ row }) => <RequestStatusBadge status={row.original.status} />,
  },
  {
    id: "progress",
    header: "Progress",
    cell: ({ row: { original: r } }) => (
      <div className="flex flex-col gap-1">
        <Progress
          value={r.progress.approved}
          max={Math.max(r.progress.total, 1)}
          aria-label={`${r.progress.approved} of ${r.progress.total} approved`}
          className="w-32 gap-1 [&_[data-slot=progress-indicator]]:bg-success"
        >
          <ProgressLabel className="text-sm font-normal tabular-nums">
            {r.progress.approved}/{r.progress.total} approved
          </ProgressLabel>
        </Progress>
        <span className="text-xs text-muted-foreground tabular-nums">
          {r.progress.submitted} submitted
        </span>
      </div>
    ),
  },
  {
    id: "deadline",
    accessorFn: (r) => r.deadlineAt.getTime(),
    header: "Deadline",
    sortFn: "basic",
    enableGlobalFilter: false,
    filterFn: filterBy((r, v) =>
      v === "week" ? !r.deadlinePassed && r.daysLeft <= 7 : r.deadlinePassed,
    ),
    cell: ({ row: { original: r } }) => (
      <DeadlineLabel date={r.deadlineDate} deadlineAt={r.deadlineAt} />
    ),
  },
  {
    id: "template",
    accessorKey: "templateName",
    header: "Template",
  },
  // Hidden helpers: searchable reference and creation order.
  { id: "ref", accessorKey: "ref" },
  {
    id: "createdAt",
    accessorFn: (r) => r.createdAt.getTime(),
    sortFn: "basic",
    enableGlobalFilter: false,
  },
  {
    id: "action",
    meta: { className: "w-10 text-right" },
    cell: ({ row: { original: r } }) => (
      <RowActionsMenu
        label={`Actions for ${r.name}`}
        actions={[
          { label: "View", icon: <EyeIcon />, href: `/requests/${r.ref}` },
          ...(r.status === "completed"
            ? [
                {
                  label: "Download",
                  icon: <DownloadIcon />,
                  downloadHref: `/api/requests/${r.ref}/export`,
                },
              ]
            : []),
        ]}
      />
    ),
  },
];

/** 2.4 — every request as a summary row with progress (approved / total, submitted beside it). */
export function RequestsTable({ requests }: { requests: RequestRow[] }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [deadline, setDeadline] = useState("all");
  const [sort, setSort] = useState("oldest");

  return (
    <section className="flex flex-col gap-3">
      <DataTableToolbar
        search={search}
        onSearchChange={setSearch}
        placeholder="Search by request name or template"
        onReset={() => {
          setSearch("");
          setStatus("all");
          setDeadline("all");
          setSort("oldest");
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
          onChange={setSort}
          options={SORT_OPTIONS}
          label="Sort"
        />
      </DataTableToolbar>
      <DataTable
        columns={columns}
        data={requests}
        getRowId={(r) => r.ref}
        search={search}
        columnFilters={filtersFrom({ status, deadline })}
        sorting={SORTS[sort].sorting}
        hiddenColumns={["ref", "createdAt"]}
        emptyMessage={
          requests.length === 0
            ? "No collation requests yet. Start one with New Request."
            : "No requests match."
        }
        noun="requests"
      />
    </section>
  );
}
