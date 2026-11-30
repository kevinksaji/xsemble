import { CheckIcon, CloudIcon } from "lucide-react";
import type { ReactNode } from "react";

import { TONE_TEXT_CLASSES } from "@/components/common/tone";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import type { SaveState } from "@/hooks/use-worksheet-autosave";
import type { TemplateField } from "@/lib/domain/fields";
import type { ValueIssue, WorksheetValues } from "@/lib/domain/worksheet";
import { cn } from "@/lib/utils";

import { WorksheetGrid } from "./worksheet-grid";

/**
 * 3.2 / 4.2 — a worksheet in a card: read-only, or editable with `onChange` (the officer while it
 * is with them, the approver whose turn it is), its cells highlighted where `issues` say.
 */
export function WorksheetCard({
  fields,
  values,
  officerName,
  description,
  action,
  onChange,
  issues,
  children,
}: {
  fields: TemplateField[];
  values: WorksheetValues;
  /** The PMC, shown in the grid's first column. */
  officerName: string;
  /** Under the title: the save state while editing, or why it is read-only. */
  description?: ReactNode;
  /** In the header, beside the title (Import Excel). */
  action?: ReactNode;
  onChange?: (values: WorksheetValues) => void;
  issues?: ValueIssue[];
  /** Above the grid: notices about the worksheet (an import's report). */
  children?: ReactNode;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        {action && <CardAction>{action}</CardAction>}
        <CardTitle>Worksheet</CardTitle>
        {description && (
          <CardDescription className="flex items-center gap-1.5">
            {description}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {children}
        <WorksheetGrid
          fields={fields}
          values={values}
          officer={{ name: officerName }}
          onChange={onChange}
          issues={issues}
        />
      </CardContent>
    </Card>
  );
}

/** Where an autosaved worksheet stands: saving, saved, unsaved or not saved. */
export function SaveStatus({ state }: { state: SaveState }) {
  switch (state) {
    case "saving":
      return (
        <>
          <Spinner className="size-3" /> Saving…
        </>
      );
    case "saved":
      return (
        <>
          <CheckIcon className={cn("size-3.5", TONE_TEXT_CLASSES.success)} />{" "}
          Autosaved
        </>
      );
    case "dirty":
      return (
        <>
          <CloudIcon className="size-3.5" /> Unsaved changes
        </>
      );
    case "error":
      return <span className="text-destructive">Not saved</span>;
  }
}
