import { type Tone, ToneBadge } from "@/components/common/tone";
import { Badge } from "@/components/ui/badge";
import {
  REQUEST_STATUS_LABELS,
  type RequestStatus,
  STATUS_LABELS,
  STATUS_TONES,
  type SubmissionStatus,
} from "@/lib/domain/status";
import { cn } from "@/lib/utils";

/** status model — Submitted and Resubmitted both read "Awaiting review", with a Resubmitted tag. */
export function StatusBadge({
  status,
  className,
}: {
  status: SubmissionStatus;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <ToneBadge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</ToneBadge>
      {status === "resubmitted" && <Badge variant="outline">Resubmitted</Badge>}
    </span>
  );
}

const REQUEST_TONES: Record<RequestStatus, Tone> = {
  in_progress: "info",
  completed: "success",
  overdue: "danger",
};

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  return (
    <ToneBadge tone={REQUEST_TONES[status]}>
      {REQUEST_STATUS_LABELS[status]}
    </ToneBadge>
  );
}
