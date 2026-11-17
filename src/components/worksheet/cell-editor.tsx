"use client";

import { type KeyboardEvent, useState } from "react";

import { DatePicker } from "@/components/common/date-picker";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { isNumericType, type TemplateField } from "@/lib/domain/fields";
import {
  cellText,
  type CellValue,
  coerceCell,
  formatAmount,
} from "@/lib/domain/worksheet";
import { cn } from "@/lib/utils";

/** The text a cell starts with: a Currency amount as "$1,234.50", anything else as stored. */
function draftText(field: TemplateField, value: CellValue | undefined): string {
  return field.type === "currency" && typeof value === "number"
    ? formatAmount(value)
    : cellText(value);
}

export type CellEditorProps = {
  field: TemplateField;
  value: CellValue | undefined;
  onCommit: (value: CellValue) => void;
  invalid?: boolean;
  /** The id of the element describing this cell's problem (`aria-describedby`). */
  errorId?: string;
  /** Marks the cell so the grid's paste can find the column it landed on. */
  cellId: string;
  onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void;
};

/** Borderless, so the control reads as a spreadsheet cell inside the grid. */
const CELL_CLASS =
  "h-9 w-full min-w-36 rounded-none border-0 bg-transparent px-2 shadow-none focus-visible:ring-2 focus-visible:ring-inset dark:bg-transparent";

/**
 * Text / Number / Currency: local draft, committed on blur, Enter or Tab (so "1." isn't coerced
 * mid-typing). A Currency cell takes "10", "$10" or "S$1,234.50" and shows "$10.00" once kept.
 */
function TextCell({
  field,
  value,
  cellId,
  invalid,
  errorId,
  onCommit,
  onKeyDown,
}: CellEditorProps) {
  const [draft, setDraft] = useState(draftText(field, value));
  const commit = () => {
    const next = coerceCell(field, draft);
    if (next !== (value ?? null)) onCommit(next);
  };
  return (
    <Input
      data-cell={cellId}
      value={draft}
      inputMode={isNumericType(field.type) ? "decimal" : undefined}
      aria-invalid={invalid || undefined}
      aria-describedby={errorId}
      aria-label={field.name}
      className={cn(
        CELL_CLASS,
        isNumericType(field.type) && "text-right tabular-nums",
      )}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Tab") commit();
        if (e.key === "Escape") setDraft(draftText(field, value));
        onKeyDown?.(e);
      }}
    />
  );
}

const CLEAR = "__clear__";

function DropdownCell({
  field,
  value,
  cellId,
  invalid,
  errorId,
  onCommit,
  onKeyDown,
}: CellEditorProps) {
  const current = typeof value === "string" ? value : null;
  const unknown = current !== null && !field.options.includes(current);
  return (
    <Select
      value={current}
      onValueChange={(v) => onCommit(v === CLEAR || v === null ? null : v)}
      items={[
        ...field.options.map((o) => ({ value: o, label: o })),
        { value: CLEAR, label: "Clear" },
      ]}
    >
      <SelectTrigger
        data-cell={cellId}
        aria-invalid={invalid || unknown || undefined}
        aria-describedby={errorId}
        aria-label={field.name}
        className={cn(CELL_CLASS, "justify-between")}
        onKeyDown={onKeyDown}
      >
        <SelectValue placeholder="Select…" />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {field.options.map((o) => (
          <SelectItem key={o} value={o}>
            {o}
          </SelectItem>
        ))}
        {current !== null && (
          <SelectItem value={CLEAR} className="text-muted-foreground">
            Clear
          </SelectItem>
        )}
      </SelectContent>
    </Select>
  );
}

function DateCell({
  field,
  value,
  cellId,
  invalid,
  errorId,
  onCommit,
  onKeyDown,
}: CellEditorProps) {
  return (
    <DatePicker
      variant="ghost"
      value={typeof value === "string" ? value : null}
      onChange={onCommit}
      clearable
      data-cell={cellId}
      aria-invalid={invalid || undefined}
      aria-describedby={errorId}
      aria-label={field.name}
      className={CELL_CLASS}
      onKeyDown={onKeyDown}
    />
  );
}

/** The editor for one cell, chosen by the field's type. */
export function CellEditor(props: CellEditorProps) {
  switch (props.field.type) {
    case "dropdown":
      return <DropdownCell {...props} />;
    case "date":
      return <DateCell {...props} />;
    default:
      return <TextCell {...props} />;
  }
}
