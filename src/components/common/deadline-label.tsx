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
