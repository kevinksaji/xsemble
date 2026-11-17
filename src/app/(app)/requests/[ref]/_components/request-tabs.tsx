"use client";

import { DownloadIcon } from "lucide-react";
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
import { FilterSelect } from "@/components/common/filter-select";
import { StatusBadge } from "@/components/common/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FieldValue } from "@/components/worksheet/field-value";
import type { MasterRow, TrackingRow } from "@/data/requests";
import { formatDate } from "@/lib/domain/deadline";
import { isNumericType, type TemplateField } from "@/lib/domain/fields";
import { PMC_HEADER } from "@/lib/domain/officer";
import { AWAITING_REVIEW, STATUS_LABELS } from "@/lib/domain/status";
import { cellText } from "@/lib/domain/worksheet";

const STATUS_FILTERS = [
  { value: "all", label: "All officers" },
  { value: "draft", label: STATUS_LABELS.draft },
  { value: "awaiting", label: "Awaiting review" },
  { value: "returned", label: STATUS_LABELS.returned },
  { value: "approved", label: STATUS_LABELS.approved },
  { value: "auto_approved", label: STATUS_LABELS.auto_approved },
  { value: "not_submitted", label: STATUS_LABELS.not_submitted },
];

/** 2.8 — PMC (officer), Project, then the template fields (searchable as text). */
function masterColumns(fields: TemplateField[]): DataTableColumn<MasterRow>[] {
  return [
    {
      id: "index",
      header: "#",
      meta: { className: "w-10 text-muted-foreground", numeric: true },
      cell: ({ row }) => row.index + 1,
    },
    {
      id: "officer",
      accessorKey: "officerName",
      header: PMC_HEADER,
      cell: ({ row: { original: r } }) => (
        <>
          {r.officerName}
          {r.status === "auto_approved" && (
            <Badge variant="outline" className="ml-2">
              Auto
            </Badge>
          )}
        </>
      ),
    },
    {
      id: "project",
      accessorFn: (r) => r.project ?? "",
      header: "Project",
      cell: ({ row: { original: r } }) => r.project ?? "—",
    },
    ...fields.map((f): DataTableColumn<MasterRow> => ({
      id: f.id,
      accessorFn: (r) => cellText(r.values[f.id]),
      header: f.name,
      meta: { numeric: isNumericType(f.type) },
      cell: ({ row }) => (
        <FieldValue field={f} value={row.original.values[f.id]} />
      ),
    })),
  ];
}

/** 2.5 — officer, project, department, AO, status, submission date. The project and AO are the
 * officer's to choose (3.4), so they show "—" until then. */
const trackingColumns: DataTableColumn<TrackingRow>[] = [
  {
    id: "officer",
    accessorKey: "officerName",
    header: "Officer",
    cell: ({ row: { original: r } }) => (
      <TwoLineCell title={r.officerName} detail={r.department} />
    ),
  },
  {
    id: "project",
    accessorFn: (r) => r.project ?? "",
    header: "Project",
    cell: ({ row: { original: r } }) => r.project ?? "—",
  },
  {
    id: "approver",
    accessorFn: (r) => r.approverName ?? "",
    header: "Approving Officer",
    cell: ({ row: { original: r } }) => r.approverName ?? "—",
  },
  {
    id: "status",
    accessorKey: "status",
    header: "Status",
    enableGlobalFilter: false,
    filterFn: filterBy((r, v) =>
      v === "awaiting" ? AWAITING_REVIEW.includes(r.status) : r.status === v,
    ),
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
  {
    id: "submitted",
    header: "Last submitted",
    cell: ({ row: { original: r } }) =>
      r.lastSubmittedAt ? formatDate(r.lastSubmittedAt) : "—",
  },
  { id: "department", accessorFn: (r) => r.department ?? "" },
];

export function RequestTabs({
  requestRef,
  fields,
  masterRows,
  tracking,
}: {
  requestRef: string;
  fields: TemplateField[];
  masterRows: MasterRow[];
  tracking: TrackingRow[];
}) {
  const router = useRouter();
  const [masterSearch, setMasterSearch] = useState("");
  const [trackSearch, setTrackSearch] = useState("");
  const [status, setStatus] = useState("all");
  const columns = useMemo(() => masterColumns(fields), [fields]);
  const awaiting = tracking.filter((t) =>
    AWAITING_REVIEW.includes(t.status),
  ).length;

  return (
    <Tabs defaultValue="master">
      <TabsList>
        <TabsTrigger value="master">Master Worksheet</TabsTrigger>
        <TabsTrigger value="tracking">
          Submission Tracking
          {awaiting > 0 && <Badge className="ml-1">{awaiting}</Badge>}
        </TabsTrigger>
      </TabsList>

      {/* 2.8 — only Approved / Auto-approved worksheets. */}
      <TabsContent value="master" className="flex flex-col gap-3 pt-2">
        <DataTableToolbar
          search={masterSearch}
          onSearchChange={setMasterSearch}
          placeholder="Search project, officer or worksheet data"
        >
          <Button
            variant="outline"
            render={<a href={`/api/requests/${requestRef}/export`} />}
            nativeButton={false}
          >
            <DownloadIcon />
            Download
          </Button>
        </DataTableToolbar>
        <p className="text-xs text-muted-foreground">
          Approved and auto-approved worksheets only
        </p>
        <DataTable
          columns={columns}
          data={masterRows}
          getRowId={(r) => r.submissionId}
          search={masterSearch}
          noun="worksheets"
          emptyMessage={
            masterRows.length === 0
              ? "No approved worksheets yet."
              : "No worksheets match."
          }
        />
      </TabsContent>

      <TabsContent value="tracking" className="flex flex-col gap-3 pt-2">
        <DataTableToolbar
          search={trackSearch}
          onSearchChange={setTrackSearch}
          placeholder="Search officer or project"
        >
          <FilterSelect
            value={status}
            onChange={setStatus}
            options={STATUS_FILTERS}
            label="Filter by status"
          />
        </DataTableToolbar>
        <DataTable
          columns={trackingColumns}
          data={tracking}
          getRowId={(r) => r.id}
          search={trackSearch}
          columnFilters={filtersFrom({ status })}
          hiddenColumns={["department"]}
          onRowClick={(r) =>
            router.push(`/requests/${requestRef}/worksheets/${r.id}`)
          }
          emptyMessage="No submissions match."
          noun="officers"
        />
      </TabsContent>
    </Tabs>
  );
}
