"use client";

import { MessageSquareDotIcon } from "lucide-react";

import {
  type DataTableColumn,
  filterBy,
  type SortingState,
  TwoLineCell,
} from "@/components/common/data-table";
import { DeadlineLabel } from "@/components/common/deadline-label";
import type { FilterOption } from "@/components/common/filter-select";
import { StatusBadge } from "@/components/common/status-badge";
import { Badge } from "@/components/ui/badge";
import type { InboxRow } from "@/data/worksheets";
import { formatDate } from "@/lib/domain/deadline";

import { ApprovalStage } from "./approval-progress";

/**
 * 3.1 / 4.1 — the columns, filters and sorts the officer's inbox and the approver's queue share.
 * Each list adds its own status filter and choice of columns.
 */

type Column = DataTableColumn<InboxRow>;

export const DEADLINE_FILTERS: FilterOption[] = [
  { value: "all", label: "All deadlines" },
  { value: "week", label: "Due this week" },
  { value: "overdue", label: "Overdue" },
];

type Sort = { label: string; sorting: SortingState };
export const SORTS = {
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
} satisfies Record<string, Sort>;
export type SortKey = keyof typeof SORTS;

export const sortOptions = (keys: readonly SortKey[]): FilterOption[] =>
  keys.map((value) => ({ value, label: SORTS[value].label }));

/** The request, with a "New remark" tag while someone's remark is unread (3.5). */
export const requestColumn: Column = {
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
};

export const officerColumn: Column = {
  id: "officer",
  accessorKey: "officerName",
  header: "Officer",
};

export const projectColumn: Column = {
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
};

/** 4.5 — where the worksheet is in its approval chain. */
export const approvalColumn: Column = {
  id: "approval",
  header: "Approval",
  enableGlobalFilter: false,
  cell: ({ row: { original: i } }) => (
    <ApprovalStage
      review={i.review}
      levels={i.approvalLevels}
      chain={i.chain}
    />
  ),
};

/** The status, filtered by the list's own buckets. */
export function statusColumn(
  matches: (row: InboxRow, bucket: string) => boolean,
): Column {
  return {
    id: "status",
    accessorKey: "status",
    header: "Status",
    enableGlobalFilter: false,
    filterFn: filterBy(matches),
    cell: ({ row: { original: i } }) => (
      <StatusBadge review={i.review} levels={i.approvalLevels} />
    ),
  };
}

export const submittedColumn: Column = {
  id: "submitted",
  accessorFn: (i) => i.lastSubmittedAt?.getTime(),
  header: "Submitted",
  sortFn: "basic",
  sortUndefined: "last",
  enableGlobalFilter: false,
  cell: ({ row: { original: i } }) =>
    i.lastSubmittedAt ? formatDate(i.lastSubmittedAt) : "—",
};

export const deadlineColumn: Column = {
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
};

/** Hidden: makes the department searchable. */
export const departmentColumn: Column = {
  id: "department",
  accessorFn: (i) => i.department ?? "",
};
