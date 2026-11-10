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

const ITEMS = FIELD_TYPES.map((t) => ({
  value: t,
  label: FIELD_TYPE_LABELS[t],
}));

/** The Field type dropdown used by the column settings and the Excel import mapping. */
export function FieldTypeSelect({
  value,
  onChange,
  disabled,
}: {
  value: FieldType;
  onChange: (type: FieldType) => void;
  disabled?: boolean;
}) {
  return (
    <Select
      value={value}
      onValueChange={(v) => v && onChange(v as FieldType)}
      items={ITEMS}
      disabled={disabled}
    >
      <SelectTrigger className="w-full" aria-label="Field type">
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {ITEMS.map((t) => (
          <SelectItem key={t.value} value={t.value}>
            {t.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
