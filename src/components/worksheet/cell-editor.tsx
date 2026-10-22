"use client";

import { FileIcon, UploadIcon, XIcon } from "lucide-react";
import { type KeyboardEvent, useRef, useState } from "react";
import { toast } from "sonner";

import { DatePicker } from "@/components/common/date-picker";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from "@/components/ui/attachment";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import type { TemplateField } from "@/lib/domain/fields";
import {
  cellText,
  type CellValue,
  coerceCell,
  isFileRef,
} from "@/lib/domain/worksheet";
import { cn } from "@/lib/utils";

export type CellEditorProps = {
  field: TemplateField;
  value: CellValue | undefined;
  onCommit: (value: CellValue) => void;
  invalid?: boolean;
  /** Marks the cell so the grid's paste can find the column it landed on. */
  cellId: string;
  onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void;
  /** Enables File Upload. */
  submissionId?: string;
};

/** Borderless, so the control reads as a spreadsheet cell inside the grid. */
const CELL_CLASS =
  "h-9 w-full min-w-36 rounded-none border-0 bg-transparent px-2 shadow-none focus-visible:ring-2 focus-visible:ring-inset dark:bg-transparent";

/** Text / Number: local draft, committed on blur, Enter or Tab (so "1." isn't coerced mid-typing). */
function TextCell({
  field,
  value,
  cellId,
  invalid,
  onCommit,
  onKeyDown,
}: CellEditorProps) {
  const [draft, setDraft] = useState(cellText(value));
  const commit = () => {
    const next = coerceCell(field, draft);
    if (next !== (value ?? null)) onCommit(next);
  };
  return (
    <Input
      data-cell={cellId}
      value={draft}
      inputMode={field.type === "number" ? "decimal" : undefined}
      aria-invalid={invalid || undefined}
      aria-label={field.name}
      className={cn(
        CELL_CLASS,
        field.type === "number" && "text-right tabular-nums",
      )}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Tab") commit();
        if (e.key === "Escape") setDraft(cellText(value));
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
        aria-label={field.name}
        className={cn(CELL_CLASS, "justify-between")}
        onKeyDown={onKeyDown}
      >
        <SelectValue placeholder="Select…" />
      </SelectTrigger>
      <SelectContent>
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
      aria-label={field.name}
      className={CELL_CLASS}
      onKeyDown={onKeyDown}
    />
  );
}

function FileCell({
  field,
  value,
  cellId,
  invalid,
  onCommit,
  onKeyDown,
  submissionId,
}: CellEditorProps) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const file = isFileRef(value) ? value : null;

  async function upload(f: File) {
    if (!submissionId) return;
    setUploading(f.name);
    try {
      const body = new FormData();
      body.set("submissionId", submissionId);
      body.set("file", f);
      const res = await fetch("/api/files", { method: "POST", body });
      const json = (await res.json()) as {
        fileId?: string;
        name?: string;
        error?: string;
      };
      if (!res.ok || !json.fileId || !json.name)
        throw new Error(json.error ?? "Upload failed");
      onCommit({ fileId: json.fileId, name: json.name });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(null);
      if (input.current) input.current.value = "";
    }
  }

  // shadcn Attachment: idle (dashed, click to upload) → uploading → done (download / remove).
  const state = uploading ? "uploading" : file ? "done" : "idle";
  return (
    <div className="flex h-9 min-w-44 items-center px-1">
      <input
        ref={input}
        type="file"
        hidden
        aria-label={`Upload ${field.name}`}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
        }}
      />
      <Attachment
        size="xs"
        state={state}
        className="w-full min-w-0"
        aria-invalid={invalid || undefined}
      >
        <AttachmentMedia>
          {state === "uploading" ? (
            <Spinner />
          ) : state === "done" ? (
            <FileIcon />
          ) : (
            <UploadIcon />
          )}
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle
            className={cn(
              state === "idle" && "font-normal text-muted-foreground",
            )}
          >
            {file?.name ??
              uploading ??
              (submissionId ? "Upload file" : "File upload")}
          </AttachmentTitle>
        </AttachmentContent>
        {file ? (
          <AttachmentTrigger
            render={
              <a
                href={`/api/files/${file.fileId}`}
                aria-label={`Download ${file.name}`}
                data-cell={cellId}
                onKeyDown={onKeyDown}
              />
            }
          />
        ) : (
          state === "idle" &&
          submissionId && (
            <AttachmentTrigger
              aria-label={`Upload ${field.name}`}
              data-cell={cellId}
              onClick={() => input.current?.click()}
              onKeyDown={onKeyDown}
            />
          )
        )}
        {file && (
          <AttachmentActions>
            <AttachmentAction
              aria-label={`Remove ${file.name}`}
              onClick={() => onCommit(null)}
            >
              <XIcon />
            </AttachmentAction>
          </AttachmentActions>
        )}
      </Attachment>
    </div>
  );
}

/** The editor for one cell, chosen by the field's type. */
export function CellEditor(props: CellEditorProps) {
  switch (props.field.type) {
    case "file":
      return <FileCell {...props} />;
    case "dropdown":
      return <DropdownCell {...props} />;
    case "date":
      return <DateCell {...props} />;
    default:
      return <TextCell {...props} />;
  }
}
