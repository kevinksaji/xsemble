import { formatDate } from "@/lib/domain/deadline";
import type { TemplateField } from "@/lib/domain/fields";
import { cellText, type CellValue } from "@/lib/domain/worksheet";

/** Read-only rendering of one field's value: a formatted date, or plain text. */
export function FieldValue({
  field,
  value,
}: {
  field: TemplateField;
  value: CellValue | undefined;
}) {
  if (
    field.type === "date" &&
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
  )
    return <>{formatDate(value)}</>;
  return <>{cellText(value)}</>;
}
