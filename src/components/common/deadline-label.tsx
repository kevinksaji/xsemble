import { CalendarIcon } from "lucide-react";

import { ToneBadge } from "@/components/common/tone";
import { Badge } from "@/components/ui/badge";
import { describeDeadline } from "@/lib/domain/deadline";
import { cn } from "@/lib/utils";

export function DeadlineLabel({
  date,
  deadlineAt,
  className,
}: {
  date: string;
  deadlineAt: Date;
  className?: string;
}) {
  const { label, overdue } = describeDeadline(date, deadlineAt);
  return (
    <span
      className={cn(
        "whitespace-nowrap",
        overdue && "text-destructive",
        className,
      )}
    >
      {label}
    </span>
  );
}

/** The deadline as a badge for page headers: "Due 12 December 2026", red once it has closed. */
export function DeadlineBadge({
  date,
  deadlineAt,
}: {
  date: string;
  deadlineAt: Date;
}) {
  const { label, overdue } = describeDeadline(date, deadlineAt);
  const content = (
    <>
      <CalendarIcon aria-hidden />
      {label}
    </>
  );
  return overdue ? (
    <ToneBadge tone="danger">{content}</ToneBadge>
  ) : (
    <Badge variant="outline">{content}</Badge>
  );
}
