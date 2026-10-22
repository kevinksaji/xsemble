"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { EyeIcon, Settings2Icon } from "lucide-react";
import { useState } from "react";
import {
  Controller,
  useForm,
  type UseFormReturn,
  useWatch,
} from "react-hook-form";

import { ErrorSummary } from "@/components/common/error-summary";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WorksheetGrid } from "@/components/worksheet/worksheet-grid";
import type { TemplateField } from "@/lib/domain/fields";
import type { WorksheetValues } from "@/lib/domain/worksheet";
import { errorMessages } from "@/lib/forms";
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

/** The template's name and columns as a form; the standalone editor and the launch page each own one. */
export function useTemplateForm(initial: {
  name: string;
  fields: TemplateField[];
}): TemplateForm {
  return useForm<TemplateFormValues, unknown, TemplateFormOutput>({
    resolver: zodResolver(templateFormSchema),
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

/**
 * 1.2 / 1.3 / 2.6 — designing a template: its name, its columns (typed in or imported from an
 * Excel file's headers) and a preview of the worksheet. `onImported` hears about the whole import,
 * including the file's rows when they were asked for (pre-fill for a request).
 */
export function TemplateBuilder({
  form,
  basedOn,
  excelImport,
  onImported,
  problemsTitle = "Fix these before saving",
}: {
  form: TemplateForm;
  basedOn?: { name: string } | null;
  /** Whether the name row offers "Import Excel": for its headers only, or for its data rows too. */
  excelImport: "columns" | "columns-and-rows" | null;
  onImported?: (result: ImportResult) => void;
  problemsTitle?: string;
}) {
  const fields = useWatch({ control: form.control, name: "fields" });
  const [tab, setTab] = useState("columns");
  const [previewValues, setPreviewValues] = useState<WorksheetValues>({});

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3">
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field
                className="min-w-64 flex-1"
                data-invalid={fieldState.invalid}
              >
                <FieldLabel htmlFor="template-name">Template name</FieldLabel>
                <Input
                  {...field}
                  id="template-name"
                  placeholder="e.g. Q4 RF Projects"
                  aria-invalid={fieldState.invalid}
                />
              </Field>
            )}
          />
          {basedOn && (
            <Badge variant="outline" className="mb-2">
              Based on {basedOn.name}
            </Badge>
          )}
          {excelImport && (
            <ImportExcelButton
              withRows={excelImport === "columns-and-rows"}
              onImported={(result) => {
                form.setValue("fields", result.fields, {
                  shouldDirty: true,
                  shouldValidate: form.formState.isSubmitted,
                });
                if (!form.getValues("name").trim())
                  form.setValue(
                    "name",
                    result.fileName.replace(/\.(xlsx|csv)$/i, ""),
                  );
                setTab("columns");
                onImported?.(result);
              }}
            />
          )}
        </CardContent>
      </Card>

      <ErrorSummary
        title={problemsTitle}
        problems={errorMessages(form.formState.errors)}
      />

      <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
        <TabsList>
          <TabsTrigger value="columns">
            <Settings2Icon />
            Column settings
          </TabsTrigger>
          <TabsTrigger value="preview">
            <EyeIcon />
            Preview
          </TabsTrigger>
        </TabsList>

        <TabsContent value="columns" className="pt-2">
          <ColumnSettings control={form.control} />
        </TabsContent>

        <TabsContent value="preview" className="flex flex-col gap-3 pt-2">
          <p className="text-sm text-muted-foreground">
            This is how officers will see the worksheet. Try it out — nothing
            you type here is saved.
          </p>
          <WorksheetGrid
            fields={displayFields(fields)}
            values={previewValues}
            onChange={setPreviewValues}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
