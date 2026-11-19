"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangleIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { parseSpreadsheetAction } from "@/actions/templates";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/common/data-table";
import { DialogBody } from "@/components/common/dialog-body";
import { ErrorSummary } from "@/components/common/error-summary";
import {
  SpreadsheetUploadButton,
  type UploadedSheet,
} from "@/components/common/file-upload-button";
import { TONE_TEXT_CLASSES } from "@/components/common/tone";
import { FieldTypeSelect } from "@/components/templates/field-type-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  buildFields,
  detectColumns,
  type DetectedColumn,
  HEADER_ISSUE_LABELS,
  nonBlankRows,
} from "@/lib/domain/excel-import";
import type { TemplateField } from "@/lib/domain/fields";
import { PMC_COLUMN } from "@/lib/domain/officer";
import {
  checkPrefillRows,
  extractPrefillRows,
  type PrefillRow,
} from "@/lib/domain/prefill-rows";
import { problemsFrom, schemaProblems } from "@/lib/forms";
import {
  importMappingSchema,
  type ImportMappingValues,
} from "@/lib/schemas/templates";
import { cn } from "@/lib/utils";

import { OptionsInput } from "./column-settings";

export type ImportResult = {
  fields: TemplateField[];
  /** The file's data rows by officer (PMC); empty unless the import asked for them (`withRows`). */
  rows: PrefillRow[];
  fileName: string;
};

/**
 * 2.6 / 2.7 — "Import columns from Excel": the headers after the first column become fields. With `withRows`
 * the data rows come too, as pre-fill for a request (a template on its own is columns only).
 */
export function ImportExcelButton({
  onImported,
  withRows,
}: {
  onImported: (r: ImportResult) => void;
  withRows: boolean;
}) {
  const [sheet, setSheet] = useState<UploadedSheet | null>(null);

  return (
    <>
      <SpreadsheetUploadButton
        parse={parseSpreadsheetAction}
        onParsed={setSheet}
        label="Import columns from Excel"
      />
      {sheet && (
        <ImportDialog
          sheet={sheet}
          withRows={withRows}
          onCancel={() => setSheet(null)}
          onConfirm={(r) => {
            setSheet(null);
            onImported(r);
            toast.success(
              withRows
                ? `Imported ${r.fields.length} columns and ${r.rows.length} rows`
                : `Imported ${r.fields.length} columns`,
            );
          }}
        />
      )}
    </>
  );
}

function ImportDialog({
  sheet,
  withRows,
  onCancel,
  onConfirm,
}: {
  sheet: UploadedSheet;
  withRows: boolean;
  onCancel: () => void;
  onConfirm: (r: ImportResult) => void;
}) {
  const [detected] = useState<DetectedColumn[]>(() => detectColumns(sheet));
  const form = useForm<ImportMappingValues>({
    resolver: zodResolver(importMappingSchema),
    defaultValues: {
      mappings: detected.map((c) => ({
        index: c.index,
        include:
          c.index !== PMC_COLUMN &&
          (c.issues.length === 0 ||
            (c.issues.includes("duplicate") && !c.issues.includes("blank"))),
        name: c.header,
        type: c.suggestedType,
        required: false,
        options: c.suggestedOptions,
      })),
    },
  });
  const mappings = useWatch({ control: form.control, name: "mappings" });
  const mappingProblems = schemaProblems(importMappingSchema, { mappings });
  // 2.7 — the first column names each row's officer (PMC), and an officer takes one row. The rows
  // are only read once the columns are sound, and a file with bad rows is refused whole.
  const imported = useMemo(() => {
    if (mappingProblems.length > 0) return null;
    const plan = buildFields(mappings);
    const rows = withRows
      ? extractPrefillRows(plan.fields, sheet, plan.columns)
      : [];
    return {
      fields: plan.fields,
      rows,
      problems: checkPrefillRows(plan.fields, rows),
    };
  }, [mappings, mappingProblems.length, sheet, withRows]);
  // Checked when the PMO clicks "Use these columns" (SGDS): the column errors sit at their inputs
  // and, with the rows' problems, in the summary at the top. They update as they are fixed.
  const [tries, setTries] = useState(0);
  const problems =
    tries > 0
      ? [
          ...problemsFrom(form.formState.errors, form.setFocus),
          ...(imported?.problems ?? []),
        ]
      : [];

  // The PMC column is never a field, so it isn't listed. `mappings` still has an entry per
  // sheet column, so `mappings[col.index]` belongs to `col`.
  const fieldColumns = detected.filter((c) => c.index !== PMC_COLUMN);
  const columns: DataTableColumn<DetectedColumn>[] = [
    {
      id: "include",
      header: "Include",
      meta: { className: "w-16" },
      cell: ({ row: { original: col } }) => (
        <Controller
          name={`mappings.${col.index}.include`}
          control={form.control}
          render={({ field }) => (
            <Checkbox
              checked={field.value}
              onCheckedChange={(c) => field.onChange(c === true)}
              aria-label={`Include column ${col.index + 1}`}
            />
          )}
        />
      ),
    },
    {
      id: "name",
      header: "Field name",
      cell: ({ row: { original: col } }) => (
        <div className="flex flex-col gap-1">
          <Controller
            name={`mappings.${col.index}.name`}
            control={form.control}
            render={({ field, fieldState }) => (
              <Input
                {...field}
                placeholder={`Column ${col.index + 1}`}
                disabled={!mappings[col.index].include}
                aria-label={`Name for column ${col.index + 1}`}
                aria-invalid={fieldState.invalid}
              />
            )}
          />
          {col.issues.map((issue) => (
            <span
              key={issue}
              className={cn(
                "flex items-center gap-1 text-xs",
                TONE_TEXT_CLASSES.warning,
              )}
            >
              <AlertTriangleIcon className="size-3" />
              {HEADER_ISSUE_LABELS[issue]}
            </span>
          ))}
        </div>
      ),
    },
    {
      id: "type",
      header: "Type",
      meta: { className: "w-40" },
      cell: ({ row: { original: col } }) => (
        <Controller
          name={`mappings.${col.index}.type`}
          control={form.control}
          render={({ field }) => (
            <FieldTypeSelect
              value={field.value}
              onChange={(type) => {
                field.onChange(type);
                // 2.6 — a column switched to Dropdown offers the values it holds (or its Excel
                // dropdown's choices) as options, to edit rather than type out.
                const options = `mappings.${col.index}.options` as const;
                if (type === "dropdown" && form.getValues(options).length === 0)
                  form.setValue(options, col.valueOptions);
              }}
              disabled={!mappings[col.index].include}
            />
          )}
        />
      ),
    },
    {
      id: "required",
      header: "Required",
      meta: { className: "w-24" },
      cell: ({ row: { original: col } }) => (
        <Controller
          name={`mappings.${col.index}.required`}
          control={form.control}
          render={({ field }) => (
            <Checkbox
              checked={field.value}
              disabled={!mappings[col.index].include}
              onCheckedChange={(c) => field.onChange(c === true)}
              aria-label="Required"
            />
          )}
        />
      ),
    },
    {
      id: "options",
      header: "Dropdown values",
      meta: { className: "w-56" },
      cell: ({ row: { original: col } }) =>
        mappings[col.index].type === "dropdown" ? (
          <Controller
            name={`mappings.${col.index}.options`}
            control={form.control}
            render={({ field, fieldState }) => (
              <OptionsInput
                value={field.value}
                onChange={field.onChange}
                label={`Dropdown values for column ${col.index + 1}`}
                invalid={fieldState.invalid}
                disabled={!mappings[col.index].include}
              />
            )}
          />
        ) : null,
    },
  ];
  const rowCount = nonBlankRows(sheet.rows).length;

  const confirm = form.handleSubmit(
    () => {
      setTries((n) => n + 1);
      if (imported && imported.problems.length === 0)
        onConfirm({
          fields: imported.fields,
          rows: imported.rows,
          fileName: sheet.fileName,
        });
    },
    () => setTries((n) => n + 1),
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Import from {sheet.fileName}</DialogTitle>
          <DialogDescription>
            The first column is the PMC (each officer&apos;s name), not a field.
            Every other header becomes a field, in the same order as the file.
            Rename or exclude columns, and check the suggested types. Columns
            formatted as Currency or Accounting in Excel become Currency, and
            columns with an Excel dropdown become Dropdown with its choices.
            {withRows &&
              ` The ${rowCount} data row${rowCount === 1 ? "" : "s"} will pre-fill the request.`}
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          <ErrorSummary
            title="Fix these before you continue"
            problems={problems}
            focusKey={tries}
          />

          <DataTable
            columns={columns}
            data={fieldColumns}
            getRowId={(c) => String(c.index)}
            noun="columns"
            paginated={false}
            rowClassName={(c) =>
              mappings[c.index].include ? undefined : "opacity-60"
            }
          />
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel import
          </Button>
          <Button onClick={confirm}>Use these columns</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
