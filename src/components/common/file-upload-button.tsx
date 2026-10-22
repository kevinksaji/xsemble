"use client";

import { FileSpreadsheetIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useRef } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useServerAction } from "@/hooks/use-server-action";
import type { ActionResult } from "@/lib/action-result";
import type { SheetData } from "@/lib/domain/excel-import";

export type UploadedSheet = SheetData & { fileName: string };

export const SPREADSHEET_ACCEPT =
  ".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

/**
 * Picks a file and has the server read it: `parse` is a Server Action that takes the file in a
 * FormData and returns what was read. The button shows a spinner while that runs, and what to do
 * with the result is the caller's business.
 */
export function FileUploadButton<T>({
  parse,
  onParsed,
  success,
  accept,
  icon,
  children,
  ...buttonProps
}: {
  parse: (formData: FormData) => Promise<ActionResult<T>>;
  onParsed: (data: T, file: File) => void;
  /** Toast message on success (nothing if it returns an empty string). */
  success?: (data: T, file: File) => string;
  /** `accept` for the file picker, e.g. ".csv,.xlsx". */
  accept: string;
  icon: ReactNode;
  children: ReactNode;
} & Omit<ComponentProps<typeof Button>, "onClick" | "disabled" | "children">) {
  const input = useRef<HTMLInputElement>(null);
  const { pending, run } = useServerAction();

  const pick = (file: File) => {
    const body = new FormData();
    body.set("file", file);
    if (input.current) input.current.value = "";
    run(() => parse(body), {
      refresh: false,
      success: success && ((data) => success(data, file)),
      onSuccess: (data) => onParsed(data, file),
    });
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) pick(f);
        }}
      />
      <Button
        {...buttonProps}
        disabled={pending}
        onClick={() => input.current?.click()}
      >
        {pending ? <Spinner /> : icon}
        {children}
      </Button>
    </>
  );
}

/** "Import Excel": a `FileUploadButton` for .xlsx / .csv sheets read by `parse`. */
export function SpreadsheetUploadButton({
  parse,
  onParsed,
  ...buttonProps
}: {
  parse: (formData: FormData) => Promise<ActionResult<UploadedSheet>>;
  onParsed: (sheet: UploadedSheet) => void;
} & Omit<ComponentProps<typeof Button>, "onClick" | "disabled" | "children">) {
  return (
    <FileUploadButton
      {...buttonProps}
      parse={parse}
      onParsed={onParsed}
      accept={SPREADSHEET_ACCEPT}
      icon={<FileSpreadsheetIcon />}
    >
      Import Excel
    </FileUploadButton>
  );
}
