"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import {
  Controller,
  useForm,
  type UseFormReturn,
  useWatch,
} from "react-hook-form";

import { ErrorSummary } from "@/components/common/error-summary";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { WorksheetGrid } from "@/components/worksheet/worksheet-grid";
import { isTemplateNameTaken, type TemplateField } from "@/lib/domain/fields";
import type { WorksheetValues } from "@/lib/domain/worksheet";
import { errorMessage } from "@/lib/errors/catalog";
import { problemsFrom } from "@/lib/forms";
import {
  type TemplateFormOutput,
  templateFormSchema,
  type TemplateFormValues,
} from "@/lib/schemas/templates";

import { ColumnSettings } from "./column-settings";
import { ImportExcelButton, type ImportResult } from "./import-excel";

export type TemplateForm = UseFormReturn<
  TemplateFormValues,
  unknown,
  TemplateFormOutput
>;

/**
 * The template's name and columns as a form; the standalone editor and the launch page each own
 * one. With `takenNames`, a name another template already has is an error on the name like any
 * other (1.2 / 2.1), so it shows when the page is submitted; the server checks again.
 */
export function useTemplateForm(
  initial: { name: string; fields: TemplateField[] },
  takenNames?: string[],
): TemplateForm {
  const schema = useMemo(
    () =>
      takenNames
        ? templateFormSchema.superRefine(({ name }, ctx) => {
            if (isTemplateNameTaken(name, takenNames))
              ctx.addIssue({
                code: "custom",
                path: ["name"],
                message: errorMessage("template_name_taken"),
              });
          })
        : templateFormSchema,
    [takenNames],
  );
  return useForm<TemplateFormValues, unknown, TemplateFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: initial,
  });
}

/** A column's name as officers see it: unnamed columns show their position. */
function displayFields(fields: TemplateField[]): TemplateField[] {
  return fields.map((f, i) => ({
    ...f,
    name: f.name.trim() || `Column ${i + 1}`,
  }));
}

/** What "Import columns from Excel" brings in, applied to a template form. */
export function TemplateImportButton({
  form,
  withRows,
  onImported,
}: {
  form: TemplateForm;
  /** Bring the file's data rows too, as pre-fill for a request (2.7). */
  withRows: boolean;
  onImported?: (result: ImportResult) => void;
}) {
  return (
    <ImportExcelButton
      withRows={withRows}
      onImported={(result) => {
        form.setValue("fields", result.fields, {
          shouldDirty: true,
          shouldValidate: form.formState.isSubmitted,
        });
        if (!form.getValues("name").trim())
          form.setValue("name", result.fileName.replace(/\.(xlsx|csv)$/i, ""));
        onImported?.(result);
      }}
    />
  );
}

/** The template's name box, with its error. `labelHidden` when a card title already names it. */
export function TemplateNameField({
  form,
  labelHidden = false,
  description,
}: {
  form: TemplateForm;
  labelHidden?: boolean;
  description?: string;
}) {
  return (
    <Controller
      name="name"
      control={form.control}
      render={({ field, fieldState }) => (
        <Field className="max-w-md" data-invalid={fieldState.invalid}>
          <FieldLabel
            htmlFor="template-name"
            className={labelHidden ? "sr-only" : undefined}
          >
            Template name
          </FieldLabel>
          <Input
            {...field}
            id="template-name"
            placeholder="e.g. Q4 RF Projects"
            aria-invalid={fieldState.invalid}
            aria-describedby={
              fieldState.invalid ? "template-name-error" : undefined
            }
          />
          {description && <FieldDescription>{description}</FieldDescription>}
          <FieldError id="template-name-error" errors={[fieldState.error]} />
        </Field>
      )}
    />
  );
}

/**
 * 1.2 / 1.3 / 2.2 / 2.6 — designing a template: its name, its columns (typed in or imported from
 * an Excel file's headers) and, always in view beneath them, a live preview of the worksheet. On
 * the launch page the name sits in the request's details instead (`nameCard={false}`).
 */
export function TemplateBuilder({
  form,
  excelImport = false,
  problemsTitle = "Fix these before saving",
  summary = true,
  nameCard = true,
}: {
  form: TemplateForm;
  /** Whether the name card offers "Import columns from Excel" (headers only). */
  excelImport?: boolean;
  problemsTitle?: string;
  /** False when the page lists every problem in its own summary (one summary per page). */
  summary?: boolean;
  /** False when the page shows the name (and the import) in a card of its own. */
  nameCard?: boolean;
}) {
  const fields = useWatch({ control: form.control, name: "fields" });
  const [previewValues, setPreviewValues] = useState<WorksheetValues>({});

  return (
    <div className="flex flex-col gap-4">
      {summary && (
        <ErrorSummary
          title={problemsTitle}
          problems={problemsFrom(form.formState.errors, form.setFocus)}
        />
      )}

      {nameCard && (
        <Card>
          <CardHeader>
            <CardTitle>Template name</CardTitle>
            <CardDescription>
              {excelImport
                ? "To start from a spreadsheet, use Import columns from Excel: its headers become the columns."
                : "The name the template is listed under on the Templates page."}
            </CardDescription>
            {excelImport && (
              <CardAction>
                <TemplateImportButton form={form} withRows={false} />
              </CardAction>
            )}
          </CardHeader>
          <CardContent>
            <TemplateNameField form={form} labelHidden />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Columns</CardTitle>
          <CardDescription>
            Set each column&apos;s type, whether it is required, and its
            dropdown values. These settings apply to officer worksheets.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ColumnSettings control={form.control} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Preview</CardTitle>
          <CardDescription>
            This is how officers will see the worksheet. Try it out — nothing
            you type here is saved.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <WorksheetGrid
            fields={displayFields(fields)}
            values={previewValues}
            onChange={setPreviewValues}
            officer={{ placeholder: "Officer's name" }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
