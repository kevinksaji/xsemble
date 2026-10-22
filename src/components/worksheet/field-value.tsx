import { formatDate } from "@/lib/domain/deadline";
import type { TemplateField } from "@/lib/domain/fields";
import { cellText, type CellValue, isFileRef } from "@/lib/domain/worksheet";

/** Read-only rendering of one field's value: file download link, formatted date, or plain text. */
export function FieldValue({
  field,
  value,
}: {
  field: TemplateField;
  value: CellValue | undefined;
}) {
  if (isFileRef(value))
    return (
      <a
        href={`/api/files/${value.fileId}`}
        className="text-primary underline-offset-4 hover:underline"
      >
        {value.name}
      </a>
    );
  if (
    field.type === "date" &&
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
  )
    return <>{formatDate(value)}</>;
  return <>{cellText(value)}</>;
}
