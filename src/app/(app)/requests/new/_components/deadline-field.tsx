"use client";

import { DatePicker } from "@/components/common/date-picker";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  dateFromDaysFromToday,
  daysFromToday,
  formatDate,
  sgtToday,
} from "@/lib/domain/deadline";

/** 2.1 — a calendar date closing 23:59 SGT; "days from today" stays as a shortcut. */
export function DeadlineField({
  value,
  onChange,
}: {
  value: string;
  onChange: (date: string) => void;
}) {
  const days = daysFromToday(value);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <Field className="w-44">
          <FieldLabel htmlFor="days">Deadline (days from today)</FieldLabel>
          <Input
            id="days"
            type="number"
            min={0}
            max={365}
            value={Number.isFinite(days) ? days : 0}
            onChange={(e) =>
              onChange(
                dateFromDaysFromToday(Math.max(0, Number(e.target.value) || 0)),
              )
            }
          />
        </Field>
        <Field className="w-56">
          <FieldLabel>Deadline date</FieldLabel>
          <DatePicker
            value={value}
            onChange={(date) => date && onChange(date)}
            disabledBefore={sgtToday()}
          />
        </Field>
      </div>
      <FieldDescription>
        Closes at 11:59pm SGT on {formatDate(value)}. After the deadline,
        undecided submissions are auto-approved.
      </FieldDescription>
    </div>
  );
}
