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
import { isNumericType, type TemplateField } from "@/lib/domain/fields";
import { PMC_HEADER } from "@/lib/domain/officer";
import { isBlank } from "@/lib/domain/worksheet";
import {
  type WorksheetRow,
  type WorksheetRowStatus,
} from "@/lib/domain/worksheet-rows";

const STATUS: Record<WorksheetRowStatus, { label: string; tone: Tone }> = {
  blank: { label: "Blank", tone: "neutral" },
  prefilled: { label: "Pre-filled", tone: "success" },
  no_recipient: { label: "Not ticked", tone: "warning" },
  not_in_source: { label: "Not in pre-fill", tone: "warning" },
  source: { label: "From pre-fill", tone: "neutral" },
};

/**
 * 2.2 / 2.7 / 2.10 — every worksheet the launch would create, one row each: its officer (the PMC
 * column), whether it matches the pre-fill source, and the values it would start with, one column
 * per field. A row is what one officer sees; they add their project and Approving Officer later.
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
        id: "officer",
        accessorKey: "officer",
        header: PMC_HEADER,
        meta: { className: "font-medium whitespace-nowrap" },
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
          numeric: isNumericType(field.type),
          className: "min-w-36 whitespace-nowrap",
        },
      })),
    ],
    [fields],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dataset preview</CardTitle>
        <CardDescription>
          {rows.length} row{rows.length === 1 ? "" : "s"}. Each row is one
          officer&apos;s worksheet and starts with the values shown. Officers
          can still edit everything before submitting. Choose the recipients
          below; each one gets a worksheet.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <DataTableToolbar
          search={search}
          onSearchChange={setSearch}
          placeholder="Search officers"
        />
        <DataTable
          columns={columns}
          data={rows}
          getRowId={(r) => `${r.status}:${r.officer}`}
          search={search}
          noun="worksheets"
          emptyMessage="Choose a pre-fill source above or the recipients below to see their worksheets."
        />
      </CardContent>
    </Card>
  );
}
