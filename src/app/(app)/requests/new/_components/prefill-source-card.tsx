"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CopySource } from "@/data/requests";
import { formatDate } from "@/lib/domain/deadline";

/** What pre-fills the new worksheets: nothing, the Excel rows read, or an earlier request's `ref`. */
export type PrefillChoice = "none" | "excel" | (string & {});

export const isRequestRef = (choice: PrefillChoice) =>
  choice.startsWith("req_");

/**
 * 2.7 / 2.10 — pick the pre-fill source: nothing, the Excel file read on the first step, or (for a
 * saved template or a copy of one) an earlier request on that saved template. Shown only when there is more than "nothing" to pick.
 */
export function PrefillSourceCard({
  choice,
  onChoose,
  excelFileName,
  copySources,
}: {
  choice: PrefillChoice;
  onChoose: (choice: PrefillChoice) => void;
  excelFileName: string | null;
  copySources: CopySource[];
}) {
  if (!excelFileName && copySources.length === 0) return null;
  const options = [
    { value: "none", label: "Blank worksheet" },
    ...(excelFileName
      ? [{ value: "excel", label: `Excel: ${excelFileName}` }]
      : []),
    ...copySources.map((s) => ({
      value: s.ref,
      label: `${s.name} · ${formatDate(s.createdAt)} · ${s.approved} of ${s.officers.length} approved`,
    })),
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Pre-fill data</CardTitle>
        <CardDescription>
          Start officers with existing data instead of blank worksheets: the
          Excel file from the first step, or an earlier request on the same
          template. Your recipients must be exactly its officers (its PMC
          column). Officers can still edit everything before submitting.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {options.length > 1 && (
          <Field>
            <FieldLabel>Pre-fill from</FieldLabel>
            <Select
              value={choice}
              onValueChange={(v) => v && onChoose(v)}
              items={options}
            >
              <SelectTrigger className="w-full max-w-md">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldDescription>
              An earlier request copies each officer&apos;s approved values.
              Fields are matched by name, like Excel headers.
            </FieldDescription>
          </Field>
        )}
      </CardContent>
    </Card>
  );
}
