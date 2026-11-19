"use client";

import {
  Card,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CopySource } from "@/data/requests";
import { formatDate } from "@/lib/domain/deadline";
import type { TemplateField } from "@/lib/domain/fields";

import { PrefillUpload } from "./prefill-upload";
import type { ExcelPrefill } from "./use-launch-prefill";

/** What pre-fills the new worksheets: nothing, an Excel file's rows, or an earlier request's `ref`. */
export type PrefillChoice = "none" | "excel" | (string & {});

export const isRequestRef = (choice: PrefillChoice) =>
  choice.startsWith("req_");

/**
 * 2.7 / 2.10 — the pre-fill method, the one place to choose what the new worksheets start with: blank, an Excel file
 * uploaded here (or the rows imported with a new template's columns), or an earlier request on
 * the saved template (or the one a copy was made from). It changes only the starting values,
 * never the recipients, which must be exactly the source's officers.
 */
export function PrefillSourceCard({
  fields,
  choice,
  onChoose,
  excel,
  onExcelLoaded,
  copySources,
  errors,
}: {
  fields: TemplateField[];
  choice: PrefillChoice;
  onChoose: (choice: PrefillChoice) => void;
  /** The Excel file read so far, if any. */
  excel: ExcelPrefill | null;
  onExcelLoaded: (excel: ExcelPrefill) => void;
  copySources: CopySource[];
  /** Why the pre-fill cannot be used as things stand; shown once the page is submitted. */
  errors: string[];
}) {
  const invalid = errors.length > 0;
  const options = [
    { value: "none", label: "Blank worksheets" },
    { value: "excel", label: "Data from an Excel file" },
    ...copySources.map((s) => ({
      value: s.ref,
      label: `${s.name} · ${formatDate(s.createdAt)} · ${s.approved} of ${s.officers.length} approved`,
    })),
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Pre-fill method</CardTitle>
        <CardDescription>
          Start officers with existing data instead of blank worksheets. The
          ticked recipients must be exactly the officers in the data (its PMC
          column). Officers can still edit everything before submitting.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Field data-invalid={invalid}>
          <FieldLabel htmlFor="prefill-from">Pre-fill from</FieldLabel>
          <Select
            value={choice}
            onValueChange={(v) => v && onChoose(v)}
            items={options}
          >
            <SelectTrigger
              id="prefill-from"
              className="w-full max-w-md"
              aria-invalid={invalid}
              aria-describedby={invalid ? "prefill-from-error" : undefined}
            >
              <SelectValue>
                {(value: string) =>
                  options.find((o) => o.value === value)?.label
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isRequestRef(choice) && (
            <FieldDescription>
              Copies each officer&apos;s approved values. Fields are matched by
              name, like Excel headers.
            </FieldDescription>
          )}
          <FieldError
            id="prefill-from-error"
            errors={errors.map((message) => ({ message }))}
          />
        </Field>

        {choice === "excel" && (
          <Field>
            <FieldLabel>Excel file</FieldLabel>
            {excel && (
              <p className="text-sm">
                <span className="font-medium">{excel.fileName}</span>:{" "}
                {excel.rows.length} row{excel.rows.length === 1 ? "" : "s"}
                {excel.importedWithColumns && ", imported with the columns"}
              </p>
            )}
            <FieldDescription>
              The first column is the PMC (each officer&apos;s name) and the
              other headers match this template&apos;s columns.
            </FieldDescription>
            <PrefillUpload
              fields={fields}
              onLoaded={onExcelLoaded}
              label={excel ? "Replace file" : "Upload Excel"}
            />
          </Field>
        )}
      </CardContent>
    </Card>
  );
}
