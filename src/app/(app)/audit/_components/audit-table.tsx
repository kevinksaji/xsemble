"use client";

import {
  DataTable,
  type DataTableColumn,
} from "@/components/common/data-table";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/domain/deadline";
import { cn } from "@/lib/utils";

export type AuditRow = {
  id: string;
  createdAt: Date;
  actorUserId: string | null;
  actorLabel: string;
  summary: string;
  action: string;
};

const columns: DataTableColumn<AuditRow>[] = [
  {
    id: "when",
    header: "When",
    meta: { className: "w-48" },
    cell: ({ row }) => formatDateTime(row.original.createdAt),
  },
  {
    id: "who",
    header: "Who",
    meta: { className: "w-48" },
    cell: ({ row: { original: e } }) => (
      <span className={cn(!e.actorUserId && "text-muted-foreground italic")}>
        {e.actorLabel}
      </span>
    ),
  },
  {
    id: "what",
    accessorKey: "summary",
    header: "What",
  },
  {
    id: "action",
    header: "Action",
    meta: { className: "w-48" },
    cell: ({ row }) => <Badge variant="outline">{row.original.action}</Badge>,
  },
];

/** 7.4 — one page of audit events (paging and filtering happen on the server). */
export function AuditTable({ rows }: { rows: AuditRow[] }) {
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(e) => e.id}
      paginated={false}
      emptyMessage="No events."
    />
  );
}
