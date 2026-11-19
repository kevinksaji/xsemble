"use client";

import { FileSpreadsheetIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useRef } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useServerAction } from "@/hooks/use-server-action";
import {
  MAX_SPREADSHEET_MB,
  type SheetData,
  spreadsheetFileProblem,
} from "@/lib/domain/excel-import";
import { type ActionResult, failure } from "@/lib/errors/result";

export type UploadedSheet = SheetData & { fileName: string };

export const SPREADSHEET_ACCEPT =
  ".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

/**
 * Picks a spreadsheet and has the server read it: `parse` is a Server Action that takes the file
 * in a FormData and returns what was read. A file of the wrong type or size is refused before it
 * is sent. The button shows a spinner while the server reads it, and what to do with the result is
 * the caller's business.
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
  const { pending, run, report } = useServerAction();

  const pick = (file: File) => {
    if (input.current) input.current.value = "";
    const problem = spreadsheetFileProblem(file);
    if (problem === "file_too_large")
      return report(
        failure(problem, { params: { maxMb: MAX_SPREADSHEET_MB } }),
      );
    if (problem) return report(failure(problem));
    const body = new FormData();
    body.set("file", file);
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
  label = "Import Excel",
  ...buttonProps
}: {
  parse: (formData: FormData) => Promise<ActionResult<UploadedSheet>>;
  onParsed: (sheet: UploadedSheet) => void;
  label?: string;
} & Omit<ComponentProps<typeof Button>, "onClick" | "disabled" | "children">) {
  return (
    <FileUploadButton
      {...buttonProps}
      parse={parse}
      onParsed={onParsed}
      accept={SPREADSHEET_ACCEPT}
      icon={<FileSpreadsheetIcon />}
    >
      {label}
    </FileUploadButton>
  );
}
