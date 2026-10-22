"use client";

import { format, parseISO } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { type ComponentProps, useState } from "react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { formatDate } from "@/lib/domain/deadline";
import { cn } from "@/lib/utils";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The shadcn Date Picker pattern (Popover + Calendar) over yyyy-MM-dd strings. A value that
 * isn't a valid date (typed or pasted earlier) is shown as is, so it can be seen and replaced.
 * Extra props go to the trigger button, so callers can size and label it.
 */
export function DatePicker({
  value,
  onChange,
  disabledBefore,
  clearable = false,
  placeholder = "Pick a date",
  className,
  ...triggerProps
}: {
  value: string | null | undefined;
  /** `null` when the date is cleared. */
  onChange: (date: string | null) => void;
  /** yyyy-MM-dd: earlier days can't be picked. */
  disabledBefore?: string;
  /** Offer "Clear date". */
  clearable?: boolean;
  placeholder?: string;
} & Omit<ComponentProps<typeof Button>, "onChange" | "value" | "children">) {
  const [open, setOpen] = useState(false);
  const iso = value && ISO_DATE.test(value) ? value : null;
  const selected = iso ? parseISO(iso) : undefined;
  const choose = (date: string | null) => {
    onChange(date);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            {...triggerProps}
            className={cn(
              "justify-between font-normal",
              !value && "text-muted-foreground",
              className,
            )}
          />
        }
      >
        {iso ? formatDate(iso) : (value ?? placeholder)}
        <CalendarIcon className="text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected}
          captionLayout="dropdown"
          disabled={
            disabledBefore ? { before: parseISO(disabledBefore) } : undefined
          }
          onSelect={(d) => d && choose(format(d, "yyyy-MM-dd"))}
        />
        {clearable && value && (
          <div className="border-t p-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => choose(null)}
            >
              Clear date
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
