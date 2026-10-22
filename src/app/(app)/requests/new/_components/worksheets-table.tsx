"use client";

import { useMemo, useState } from "react";

import {
  DataTable,
  type DataTableColumn,
  DataTableToolbar,
} from "@/components/common/data-table";
import { type Tone, ToneBadge } from "@/components/common/tone";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FieldValue } from "@/components/worksheet/field-value";
import type { GroupMember } from "@/data/groups";
import type { TemplateField } from "@/lib/domain/fields";
import { isBlank } from "@/lib/domain/worksheet";
import {
  type WorksheetRow,
  type WorksheetRowStatus,
} from "@/lib/domain/worksheet-rows";

const STATUS: Record<WorksheetRowStatus, { label: string; tone: Tone }> = {
  blank: { label: "Blank", tone: "neutral" },
  prefilled: { label: "Pre-filled", tone: "success" },
  no_recipient: { label: "No recipient", tone: "warning" },
  not_in_source: { label: "Not in pre-fill", tone: "warning" },
};

/**
 * 2.2 / 2.7 / 2.10 — every worksheet the launch would create, one row each: the project, its
 * officer, whether it matches the pre-fill source, and the values it would start with, one
 * column per field. A row is what one officer sees.
 */
export function WorksheetsTable({
  fields,
  rows,
}: {
  fields: TemplateField[];
  rows: WorksheetRow<GroupMember>[];
}) {
  const [search, setSearch] = useState("");
  const columns = useMemo<DataTableColumn<WorksheetRow<GroupMember>>[]>(
    () => [
      {
        id: "project",
        accessorKey: "project",
        header: "Project",
        meta: { className: "font-medium whitespace-nowrap" },
      },
      {
        id: "officer",
        accessorFn: (r) => r.recipient?.name ?? "",
        header: "Officer",
        cell: ({ row }) => row.original.recipient?.name ?? "—",
        meta: { className: "whitespace-nowrap" },
      },
      {
        id: "approver",
        accessorFn: (r) => r.recipient?.approverName ?? "",
        header: "Approving Officer",
        cell: ({ row }) => row.original.recipient?.approverName ?? "—",
        meta: { className: "whitespace-nowrap" },
      },
      {
        id: "status",
        header: "Pre-fill",
        enableGlobalFilter: false,
        cell: ({ row }) => {
          const { label, tone } = STATUS[row.original.status];
          return <ToneBadge tone={tone}>{label}</ToneBadge>;
        },
      },
      ...fields.map((field): DataTableColumn<WorksheetRow<GroupMember>> => ({
        id: field.id,
        header: field.required ? `${field.name} *` : field.name,
        enableGlobalFilter: false,
        cell: ({ row }) => {
          const value = row.original.values[field.id];
          return isBlank(value) ? (
            <span className="text-muted-foreground">—</span>
          ) : (
            <FieldValue field={field} value={value} />
          );
        },
        meta: {
          numeric: field.type === "number",
          className: "min-w-36 whitespace-nowrap",
        },
      })),
    ],
    [fields],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Worksheets</CardTitle>
        <CardDescription>
          {rows.length} row{rows.length === 1 ? "" : "s"}. Each row is one
          officer&apos;s worksheet and starts with the values shown. Officers
          can still edit everything before submitting.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <DataTableToolbar
          search={search}
          onSearchChange={setSearch}
          placeholder="Search projects or officers"
        />
        <DataTable
          columns={columns}
          data={rows}
          getRowId={(r) => `${r.status}:${r.project}`}
          search={search}
          noun="worksheets"
          emptyMessage="Choose a group and its recipients to see their worksheets."
        />
      </CardContent>
    </Card>
  );
}
