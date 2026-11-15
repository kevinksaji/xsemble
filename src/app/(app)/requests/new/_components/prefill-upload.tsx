"use client";

import { FileSpreadsheetIcon } from "lucide-react";
import { useState } from "react";

import { parsePrefillAction } from "@/actions/requests";
import { ErrorSummary } from "@/components/common/error-summary";
import {
  FileUploadButton,
  SPREADSHEET_ACCEPT,
} from "@/components/common/file-upload-button";
import { TONE_TEXT_CLASSES } from "@/components/common/tone";
import type { TemplateField } from "@/lib/domain/fields";
import type { PrefillSheet } from "@/lib/domain/prefill-rows";

import type { ExcelPrefill } from "./use-launch-prefill";

/**
 * 2.7 — upload an Excel file of pre-fill data for the template as it is now: the first column is
 * the PMC (each officer's name) and the other headers must match field names. The server reads the file and sends
 * back its rows or its problems; a file with any problem is refused whole.
 */
export function PrefillUpload({
  fields,
  onLoaded,
  label = "Upload Excel",
}: {
  fields: TemplateField[];
  onLoaded: (excel: ExcelPrefill) => void;
  label?: string;
}) {
  const [rejected, setRejected] = useState<{
    fileName: string;
    problems: string[];
  } | null>(null);
  const [notes, setNotes] = useState<PrefillSheet["notes"] | null>(null);

  return (
    <div className="flex flex-col gap-3">
      <div>
        <FileUploadButton
          variant="outline"
          accept={SPREADSHEET_ACCEPT}
          icon={<FileSpreadsheetIcon />}
          parse={(body) => {
            body.set("fields", JSON.stringify(fields));
            return parsePrefillAction(body);
          }}
          onParsed={({ fileName, rows, problems, notes }) => {
            setNotes(problems.length === 0 ? notes : null);
            setRejected(problems.length > 0 ? { fileName, problems } : null);
            if (problems.length === 0) onLoaded({ fileName, rows });
          }}
          success={({ fileName, rows, problems }) =>
            problems.length === 0
              ? `Read ${rows.length} row${rows.length === 1 ? "" : "s"} from ${fileName}`
              : ""
          }
        >
          {label}
        </FileUploadButton>
      </div>
      {rejected && (
        <ErrorSummary
          title={`${rejected.fileName} cannot be used. Fix these and upload it again.`}
          problems={rejected.problems}
        />
      )}
      {notes && (notes.ignored.length > 0 || notes.missing.length > 0) && (
        <p className={`text-xs ${TONE_TEXT_CLASSES.warning}`}>
          {notes.ignored.length > 0 &&
            `Columns not in this template were skipped: ${notes.ignored.join(", ")}. `}
          {notes.missing.length > 0 &&
            `No column for: ${notes.missing.join(", ")}.`}
        </p>
      )}
    </div>
  );
}
