import { type Tone, ToneBadge } from "@/components/common/tone";
import { Badge } from "@/components/ui/badge";
import type { ApprovalLevel } from "@/lib/domain/approval-levels";
import {
  type ReviewState,
  STATUS_LABELS,
  STATUS_TONES,
} from "@/lib/domain/review";
import { REQUEST_STATUS_LABELS, type RequestStatus } from "@/lib/domain/status";
import { cn } from "@/lib/utils";

/**
 * status model — a worksheet's status, with the level deciding while it is in review ("In review
 * · DD") and a Resubmitted tag once it has been sent more than once.
 */
export function StatusBadge({
  review,
  levels,
  className,
}: {
  review: ReviewState;
  levels: readonly ApprovalLevel[];
  className?: string;
}) {
  const { status, currentLevel, round } = review;
  const level =
    status === "in_review" && currentLevel !== null
      ? levels[currentLevel]?.name
      : undefined;
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <ToneBadge tone={STATUS_TONES[status]}>
        {level ? `${STATUS_LABELS[status]} · ${level}` : STATUS_LABELS[status]}
      </ToneBadge>
      {status === "in_review" && round > 1 && (
        <Badge variant="outline">Resubmitted</Badge>
      )}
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
