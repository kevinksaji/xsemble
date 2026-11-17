"use client";

import { LockIcon } from "lucide-react";
import { type ClipboardEvent, useLayoutEffect, useRef } from "react";

import { Kbd } from "@/components/ui/kbd";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  FIELD_TYPE_LABELS,
  isNumericType,
  type TemplateField,
} from "@/lib/domain/fields";
import { PMC_HEADER } from "@/lib/domain/officer";
import {
  type CellValue,
  coerceCell,
  isBlank,
  parseClipboardGrid,
  type ValueIssue,
  type WorksheetValues,
} from "@/lib/domain/worksheet";
import { cn } from "@/lib/utils";

import { CellEditor } from "./cell-editor";
import { FieldValue } from "./field-value";

/** Spreadsheet-style column letters: A, B, … Z, AA, AB, … */
const cellIssueId = (fieldId: string) => `cell-issue-${fieldId}`;

/** Moves focus to a field's cell in the editable grid, e.g. from an error summary. */
export function focusCell(fields: TemplateField[], fieldId: string): void {
  const index = fields.findIndex((f) => f.id === fieldId);
  document
    .querySelector<HTMLElement>(`[data-cell="${index}"]`)
    ?.focus({ preventScroll: false });
}

function columnLetter(index: number): string {
  let n = index + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** A cell in a read-only worksheet. */
function ReadOnlyCell({
  field,
  value,
  cellId,
}: {
  field: TemplateField;
  value: CellValue | undefined;
  cellId: string;
}) {
  return (
    <div
      data-cell={cellId}
      tabIndex={-1}
      className={cn(
        "flex h-9 min-w-36 items-center px-2 text-sm",
        isNumericType(field.type) && "justify-end tabular-nums",
        isBlank(value) && "text-muted-foreground",
      )}
    >
      {isBlank(value) ? "—" : <FieldValue field={field} value={value} />}
    </div>
  );
}

/**
 * A worksheet as a spreadsheet grid — the only custom table (3.2): the built-in PMC column (the
 * officer, locked) and then the template's fields as columns, over one fixed row holding the
 * officer's values. Built on the shadcn Table, adding Excel-style column letters and pasting a row
 * of cells copied from Excel. Editable when `onChange` is given; otherwise read-only.
 */
export function WorksheetGrid({
  fields,
  values,
  onChange,
  issues = [],
  officer,
}: {
  fields: TemplateField[];
  values: WorksheetValues;
  /** Omit for a read-only worksheet. */
  onChange?: (values: WorksheetValues) => void;
  issues?: ValueIssue[];
  /** The PMC: the officer's name, or a placeholder in a preview. Never editable. */
  officer: { name: string } | { placeholder: string };
}) {
  const readOnly = !onChange;
  // Back-to-back edits (a commit on blur followed by a paste) chain from the latest values.
  const latest = useRef(values);
  useLayoutEffect(() => {
    latest.current = values;
  }, [values]);
  const issueByField = new Map(issues.map((i) => [i.fieldId, i.message]));

  const update = (next: WorksheetValues) => {
    latest.current = next;
    onChange?.(next);
  };

  // Paste a row of cells copied from Excel, starting at the focused cell; what doesn't fit is dropped.
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    if (readOnly) return;
    const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-cell]");
    const text = e.clipboardData.getData("text/plain");
    if (!cell || !text) return;
    const grid = parseClipboardGrid(text);
    if (grid.length <= 1 && (grid[0]?.length ?? 0) <= 1) return; // single value: normal paste
    e.preventDefault();
    const start = Number(cell.dataset.cell);
    const next = { ...latest.current };
    (grid[0] ?? []).forEach((raw, j) => {
      const field = fields[start + j];
      if (field) next[field.id] = coerceCell(field, raw);
    });
    update(next);
  };

  return (
    <div className="flex flex-col gap-2">
      <div
        onPaste={onPaste}
        className="overflow-x-auto rounded-lg border bg-card"
      >
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="w-10 text-center text-xs text-muted-foreground">
                #
              </TableHead>
              <TableHead className="border-l px-2 align-bottom">
                <div className="flex flex-col py-1.5">
                  <span className="text-xs text-muted-foreground">Officer</span>
                  <span className="flex items-center gap-1 font-medium whitespace-nowrap">
                    {PMC_HEADER}
                    <LockIcon
                      className="size-3 text-muted-foreground"
                      aria-label="Filled in for you"
                    />
                  </span>
                  <span className="text-xs font-normal text-muted-foreground">
                    Officer&apos;s name
                  </span>
                </div>
              </TableHead>
              {fields.map((field, index) => (
                <TableHead
                  key={field.id}
                  className="border-l px-2 align-bottom"
                >
                  <div className="flex flex-col py-1.5">
                    <span className="text-xs text-muted-foreground">
                      {columnLetter(index)}
                    </span>
                    <span className="flex items-center gap-1 font-medium whitespace-nowrap">
                      {field.name}
                      {field.required && (
                        <span
                          className="text-destructive"
                          aria-label="required"
                        >
                          *
                        </span>
                      )}
                    </span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {FIELD_TYPE_LABELS[field.type]}
                    </span>
                  </div>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="w-10 text-center text-xs text-muted-foreground tabular-nums">
                1
              </TableCell>
              <TableCell className="border-l px-2">
                <div
                  className={cn(
                    "flex h-9 min-w-36 items-center text-sm font-medium whitespace-nowrap",
                    "placeholder" in officer &&
                      "font-normal text-muted-foreground",
                  )}
                >
                  {"name" in officer ? officer.name : officer.placeholder}
                </div>
              </TableCell>
              {fields.map((field, index) => {
                const value = values[field.id];
                const issue = issueByField.get(field.id);
                const content = readOnly ? (
                  <ReadOnlyCell
                    field={field}
                    value={value}
                    cellId={String(index)}
                  />
                ) : (
                  <CellEditor
                    // Re-mount when the stored value changes externally (paste, import) so drafts reset.
                    key={`${field.id}:${JSON.stringify(value ?? null)}`}
                    field={field}
                    value={value}
                    cellId={String(index)}
                    invalid={issue !== undefined}
                    errorId={issue ? cellIssueId(field.id) : undefined}
                    onCommit={(v) =>
                      update({ ...latest.current, [field.id]: v })
                    }
                  />
                );
                return (
                  <TableCell
                    key={field.id}
                    className={cn("border-l p-0", issue && "bg-destructive/5")}
                  >
                    {issue ? (
                      <>
                        <Tooltip>
                          <TooltipTrigger render={<div />}>
                            {content}
                          </TooltipTrigger>
                          <TooltipContent>{issue}</TooltipContent>
                        </Tooltip>
                        {/* The same message for screen readers, linked from the input. */}
                        <span id={cellIssueId(field.id)} className="sr-only">
                          {issue}
                        </span>
                      </>
                    ) : (
                      content
                    )}
                  </TableCell>
                );
              })}
            </TableRow>
          </TableBody>
        </Table>
      </div>
      {!readOnly && (
        <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          Click any cell to edit · <Kbd>Tab</Kbd> to move between cells · Paste
          a row from Excel
        </p>
      )}
    </div>
  );
}
