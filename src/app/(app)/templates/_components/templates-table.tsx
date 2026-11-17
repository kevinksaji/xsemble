"use client";

import { ArrowRightIcon, CopyIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import {
  DataTable,
  type DataTableColumn,
  DataTableToolbar,
  TwoLineCell,
} from "@/components/common/data-table";
import { RowActionsMenu } from "@/components/common/row-actions-menu";
import type { TemplateField } from "@/lib/domain/fields";

import { DeleteTemplateDialog } from "./delete-template";

export type TemplateRow = {
  id: string;
  name: string;
  fields: TemplateField[];
  version: number;
  usedBy: number;
};

const columns: DataTableColumn<TemplateRow>[] = [
  {
    id: "name",
    accessorKey: "name",
    header: "Template",
    cell: ({ row: { original: t } }) => (
      <TwoLineCell title={t.name} detail={`v${t.version}`} />
    ),
  },
  {
    id: "fields",
    accessorFn: (t) => t.fields.map((f) => f.name).join(" "),
    header: "Fields",
    // Field names stay searchable through the accessor; the list only shows how many.
    cell: ({ row: { original: t } }) =>
      `${t.fields.length} field${t.fields.length === 1 ? "" : "s"}`,
  },
  {
    id: "usedBy",
    header: "Used by",
    cell: ({ row }) =>
      `${row.original.usedBy} request${row.original.usedBy === 1 ? "" : "s"}`,
  },
  {
    id: "action",
    meta: { className: "w-10 text-right" },
    cell: ({ row: { original: t } }) => <TemplateActions template={t} />,
  },
];

/** A template's "⋯" menu: launch, duplicate, edit, or delete after a confirmation (1.7). */
function TemplateActions({ template: t }: { template: TemplateRow }) {
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <RowActionsMenu
        label={`Actions for ${t.name}`}
        actions={[
          {
            label: "Launch",
            icon: <ArrowRightIcon />,
            href: `/requests/new?start=existing&template=${t.id}`,
          },
          {
            label: "Duplicate",
            icon: <CopyIcon />,
            href: `/templates/new?from=${t.id}`,
          },
          { label: "Edit", icon: <PencilIcon />, href: `/templates/${t.id}` },
          {
            label: "Delete",
            icon: <Trash2Icon />,
            destructive: true,
            separated: true,
            onClick: () => setDeleting(true),
          },
        ]}
      />
      <DeleteTemplateDialog
        template={t}
        open={deleting}
        onOpenChange={setDeleting}
      />
    </>
  );
}

/** 1.3 / 1.4 / 1.6 / 1.7 — search or browse the library; launch, duplicate, edit or delete. */
export function TemplatesTable({ templates }: { templates: TemplateRow[] }) {
  const [search, setSearch] = useState("");
  return (
    <section className="flex flex-col gap-3">
      <DataTableToolbar
        search={search}
        onSearchChange={setSearch}
        placeholder="Search templates or fields"
      />
      <DataTable
        columns={columns}
        data={templates}
        getRowId={(t) => t.id}
        search={search}
        noun="templates"
        emptyMessage={
          templates.length === 0
            ? "No templates yet. Create one to get started."
            : "No templates match."
        }
      />
    </section>
  );
}
