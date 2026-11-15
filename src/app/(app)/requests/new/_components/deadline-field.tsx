"use client";

import type { Ref } from "react";

import { DatePicker } from "@/components/common/date-picker";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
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
  inputRef,
  error,
}: {
  value: string;
  onChange: (date: string) => void;
  /** Where focus goes from the error summary. */
  inputRef?: Ref<HTMLInputElement>;
  error?: string;
}) {
  const days = daysFromToday(value);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <Field className="w-44" data-invalid={Boolean(error)}>
          <FieldLabel htmlFor="days">Deadline (days from today)</FieldLabel>
          <Input
            ref={inputRef}
            id="days"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "deadline-error" : undefined}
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
      <FieldError id="deadline-error">{error}</FieldError>
      <FieldDescription>
        Closes at 11:59pm SGT on {formatDate(value)}. After the deadline,
        undecided submissions are auto-approved.
      </FieldDescription>
    </div>
  );
}
