"use client";

import { parseWorksheetFileAction } from "@/actions/worksheets";
import { SpreadsheetUploadButton } from "@/components/common/file-upload-button";
import type { TemplateField } from "@/lib/domain/fields";
import {
  importWorksheetValues,
  type WorksheetImport,
} from "@/lib/domain/worksheet-import";

/**
 * 6.1 — "Import Excel" on the worksheet toolbar. The file is read on the server; matching
 * columns to the frozen template fields and validating values happens in `importWorksheetValues`.
 * The values are handed back to fill the worksheet, where they can be reviewed and edited before
 * submitting.
 */
export function ImportValuesButton({
  fields,
  onImported,
}: {
  fields: TemplateField[];
  onImported: (result: WorksheetImport, fileName: string) => void;
}) {
  return (
    <SpreadsheetUploadButton
      variant="outline"
      size="sm"
      parse={parseWorksheetFileAction}
      onParsed={(sheet) =>
        onImported(importWorksheetValues(fields, sheet), sheet.fileName)
      }
    />
  );
}
