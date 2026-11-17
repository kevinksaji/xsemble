import { formatDate } from "@/lib/domain/deadline";
import type { TemplateField } from "@/lib/domain/fields";
import { cellText, type CellValue, formatAmount } from "@/lib/domain/worksheet";

/** Read-only rendering of one field's value: a formatted date or amount, or plain text. */
export function FieldValue({
  field,
  value,
}: {
  field: TemplateField;
  value: CellValue | undefined;
}) {
  if (field.type === "currency" && typeof value === "number")
    return <>{formatAmount(value)}</>;
  if (
    field.type === "date" &&
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
  )
    return <>{formatDate(value)}</>;
  return <>{cellText(value)}</>;
}
