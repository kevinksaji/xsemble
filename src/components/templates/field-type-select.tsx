"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FIELD_TYPE_LABELS,
  FIELD_TYPES,
  type FieldType,
} from "@/lib/domain/fields";

const ALL = FIELD_TYPES.map((t) => ({ value: t, label: FIELD_TYPE_LABELS[t] }));
const WITHOUT_FILE = ALL.filter((t) => t.value !== "file");

/** The Field type dropdown used by the column settings and the Excel import mapping. */
export function FieldTypeSelect({
  value,
  onChange,
  disabled,
  allowFile = true,
}: {
  value: FieldType;
  onChange: (type: FieldType) => void;
  disabled?: boolean;
  /** File Upload columns can't be imported from a spreadsheet. */
  allowFile?: boolean;
}) {
  const items = allowFile ? ALL : WITHOUT_FILE;
  return (
    <Select
      value={value}
      onValueChange={(v) => v && onChange(v as FieldType)}
      items={items}
      disabled={disabled}
    >
      <SelectTrigger className="w-full" aria-label="Field type">
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {items.map((t) => (
          <SelectItem key={t.value} value={t.value}>
            {t.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
