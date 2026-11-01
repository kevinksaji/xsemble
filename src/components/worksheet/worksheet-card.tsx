import type { ReactNode } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { TemplateField } from "@/lib/domain/fields";
import type { WorksheetValues } from "@/lib/domain/worksheet";

import { WorksheetGrid } from "./worksheet-grid";

/** A worksheet shown read-only in a card (AO review, PMO follow-up). */
export function WorksheetCard({
  fields,
  values,
  officerName,
  description,
}: {
  fields: TemplateField[];
  /** The PMC, shown in the grid's first column. */
  officerName: string;
  values: WorksheetValues;
  description?: ReactNode;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Worksheet</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        <WorksheetGrid
          fields={fields}
          values={values}
          officer={{ name: officerName }}
        />
      </CardContent>
    </Card>
  );
}
