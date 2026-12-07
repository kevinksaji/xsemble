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
  TwoLineCell,
} from "@/components/common/data-table";
import { ErrorSummary } from "@/components/common/error-summary";
import {
  type FilterOption,
  FilterSelect,
} from "@/components/common/filter-select";
import { ToneBadge } from "@/components/common/tone";
import { Badge } from "@/components/ui/badge";
import { ApprovalBar } from "@/components/worksheet/approval-progress";
import {
  deadlineColumn,
  departmentColumn,
  projectColumn,
  type SortKey,
  sortOptions,
  SORTS,
  submittedColumn,
} from "@/components/worksheet/inbox-columns";
import type { InboxRow } from "@/data/worksheets";
import { describeDeadline } from "@/lib/domain/deadline";
import { isApproved } from "@/lib/domain/review";
import { errorMessage } from "@/lib/errors/catalog";

import {
  BulkApproveBar,
  type BulkApproveResult,
  worksheets,
} from "./bulk-approve-bar";
import {
  approvalDetail,
  groupSummary,
  isAwaitingMe,
  isWithOfficer,
  isWithOtherLevels,
  queueStatus,
  requestGroup,
} from "./queue-rules";

const STATUS_FILTERS: FilterOption[] = [
  { value: "all", label: "All statuses" },
  { value: "mine", label: "Awaiting you" },
  { value: "others", label: "With other levels" },
  { value: "officer", label: "With officer" },
  { value: "approved", label: "Approved" },
];

const SORT_KEYS: SortKey[] = ["newest", "oldest_submitted", "project"];

/** 4.1 status buckets, from the viewer's level in each chain. */
function matchesStatus(i: InboxRow, bucket: string): boolean {
  switch (bucket) {
    case "mine":
      return isAwaitingMe(i);
    case "others":
      return isWithOtherLevels(i);
    case "officer":
      return isWithOfficer(i);
    case "approved":
      return isApproved(i.status);
    default:
      return true;
  }
}

/** Hidden: keeps each request's rows together. */
const requestColumn: DataTableColumn<InboxRow> = {
  id: "request",
  accessorKey: "requestRef",
  sortFn: "alphanumeric",
  enableGlobalFilter: false,
};

/** Hidden: makes the request's name searchable. */
const requestNameColumn: DataTableColumn<InboxRow> = {
  id: "requestName",
  accessorKey: "requestName",
};

/** The officer, with a "New remark" tag while someone's remark is unread (3.5). */
const officerColumn: DataTableColumn<InboxRow> = {
  id: "officer",
  accessorKey: "officerName",
  header: "Officer",
  cell: ({ row: { original: i } }) => (
    <TwoLineCell
      title={
        <span className="flex items-center gap-2">
          {i.officerName}
          {i.unreadRemarks > 0 && (
            <Badge className="gap-1 bg-primary/15 text-primary">
              <MessageSquareDotIcon className="size-3" />
              New remark
            </Badge>
          )}
        </span>
      }
    />
  ),
};

/** 4.1 — the status from the approver's side: "Awaiting you", "With DD", "With officer" … */
const statusColumn: DataTableColumn<InboxRow> = {
  id: "status",
  accessorKey: "status",
  header: "Status",
  enableGlobalFilter: false,
  filterFn: filterBy(matchesStatus),
  cell: ({ row: { original: i } }) => {
    const { label, tone } = queueStatus(i);
    return (
      <span className="inline-flex items-center gap-1">
        <ToneBadge tone={tone}>{label}</ToneBadge>
        {i.status === "in_review" && i.review.round > 1 && (
          <Badge variant="outline">Resubmitted</Badge>
        )}
      </span>
    );
  },
};

/** 4.5 — the progress bar, with how far along and who has it under it. */
const approvalColumn: DataTableColumn<InboxRow> = {
  id: "approval",
  header: "Approval",
  enableGlobalFilter: false,
  cell: ({ row: { original: i } }) => (
    <div className="flex min-w-36 flex-col gap-1.5">
      <ApprovalBar
        review={i.review}
        levels={i.approvalLevels}
        chain={i.chain}
      />
      <span className="text-xs text-muted-foreground">{approvalDetail(i)}</span>
    </div>
  ),
};

const columns = [
  requestColumn,
  requestNameColumn,
  officerColumn,
  projectColumn,
  statusColumn,
  approvalColumn,
  submittedColumn,
  // Hidden: orders the requests. Each group's header shows the deadline once.
  deadlineColumn,
  departmentColumn,
];

const HIDDEN = ["request", "requestName", "deadline", "department"];

/**
 * A request's header: its deadline as a badge ("Due …", red within 3 days; "Closed …" once
 * past) and how many of its worksheets there are and await the viewer.
 */
function groupDetail(rows: InboxRow[]) {
  const [first] = rows;
  const { label, overdue } = describeDeadline(
    first.deadlineDate,
    first.deadlineAt,
  );
  return (
    <span className="flex items-center gap-2 text-sm text-muted-foreground">
      {!overdue && first.daysLeft <= 3 ? (
        <ToneBadge tone="danger">{label}</ToneBadge>
      ) : (
        <Badge variant="outline">{label}</Badge>
      )}
      {groupSummary(rows)}
    </span>
  );
}

/** 4.1 — only a submitted worksheet opens; a draft is listed for its status alone. */
const canOpen = (i: InboxRow) => i.submitted;

/**
 * 4.1 — the worksheets of active requests (deadline not passed) with the viewer in their approval
 * chain, grouped by request, soonest deadline first, with where each is: awaiting the viewer,
 * with other levels, with its officer (not submitted yet, or returned) or approved.
 * 4.4 — those awaiting the viewer can be ticked and approved together. Changing the search, a
 * filter or the sort clears the selection, so a worksheet the viewer can no longer see is never
 * approved.
 */
export function ActiveReviewTable({ items }: { items: InboxRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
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
        columnFilters={filtersFrom({ status })}
        // Grouped by request, soonest deadline first, then in the chosen order within each.
        sorting={[
          { id: "deadline", desc: false },
          { id: "request", desc: false },
          ...SORTS[sort].sorting,
        ]}
        groupBy={requestGroup}
        groupDetail={groupDetail}
        hiddenColumns={HIDDEN}
        onRowClick={(i) => router.push(`/reviews/${i.id}`)}
        canClick={canOpen}
        emptyMessage={
          items.length === 0
            ? "No requests are open for review."
            : "Nothing matches these filters."
        }
        noun="worksheets"
        selection={{
          selected,
          onChange: setTicked,
          canSelect: isAwaitingMe,
          label: (i) => `Select ${i.officerName}'s ${i.requestName} worksheet`,
          allLabel: "Select every worksheet awaiting you",
          groupLabel: (name) =>
            `Select every worksheet awaiting you in ${name}`,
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

/**
 * 4.1 — past requests (deadline passed): every worksheet in them is decided, so nothing needs
 * the viewer. Newest first, each request closed until opened; submitted worksheets still open,
 * read-only.
 */
export function PastReviewTable({ items }: { items: InboxRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  return (
    <section className="flex flex-col gap-3">
      <DataTableToolbar
        search={search}
        onSearchChange={setSearch}
        placeholder="Search request, officer or project"
      />
      <DataTable
        columns={columns}
        data={items}
        getRowId={(i) => i.id}
        search={search}
        sorting={[
          { id: "deadline", desc: true },
          { id: "request", desc: false },
          { id: "project", desc: false },
        ]}
        groupBy={requestGroup}
        groupDetail={groupDetail}
        groupsStartClosed
        hiddenColumns={HIDDEN}
        onRowClick={(i) => router.push(`/reviews/${i.id}`)}
        canClick={canOpen}
        emptyMessage={
          items.length === 0
            ? "No past requests yet."
            : "Nothing matches this search."
        }
        noun="worksheets"
      />
    </section>
  );
}
