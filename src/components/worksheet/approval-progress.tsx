import {
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotIcon,
  CircleSlashIcon,
  Undo2Icon,
} from "lucide-react";
import type { ReactNode } from "react";

import { TwoLineCell } from "@/components/common/data-table";
import {
  type Tone,
  TONE_TEXT_CLASSES,
  ToneBadge,
} from "@/components/common/tone";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { ApprovalLevel } from "@/lib/domain/approval-levels";
import { formatDateTime } from "@/lib/domain/deadline";
import {
  type ChainLink,
  levelSteps,
  type ProgressStep,
  type ReviewState,
  stageSummary,
  type StepperStep,
  type StepState,
} from "@/lib/domain/review";
import { cn } from "@/lib/utils";

const STEP_STATES: Record<
  StepState,
  { label: string; tone: Tone; icon: ReactNode }
> = {
  done: { label: "Done", tone: "success", icon: <CircleCheckIcon /> },
  current: { label: "Now", tone: "info", icon: <CircleDotIcon /> },
  returned: { label: "Returned", tone: "warning", icon: <Undo2Icon /> },
  upcoming: { label: "To come", tone: "neutral", icon: <CircleDashedIcon /> },
  closed: { label: "Closed", tone: "neutral", icon: <CircleSlashIcon /> },
};

/**
 * 4.5 — a worksheet's way through its approval chain, level by level: each level with its
 * approver and when they approved. The outcome is the worksheet's status badge. Shown to the
 * officer, the approvers and the PMO.
 */
export function ApprovalProgress({ steps }: { steps: ProgressStep[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Approval progress</CardTitle>
        <CardDescription>
          Each level approves in turn before the worksheet reaches the PMO.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ItemGroup className="gap-1">
          {steps.map((step) => {
            const { label, tone, icon } = STEP_STATES[step.state];
            const detail = [
              step.person,
              step.at ? formatDateTime(step.at) : null,
            ].filter(Boolean);
            return (
              <Item key={step.key} size="sm" className="px-0 py-1.5">
                <ItemMedia
                  variant="icon"
                  className={cn(TONE_TEXT_CLASSES[tone])}
                >
                  {icon}
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>
                    {step.label}
                    <ToneBadge tone={tone}>{label}</ToneBadge>
                  </ItemTitle>
                  {detail.length > 0 && (
                    <ItemDescription>{detail.join(", ")}</ItemDescription>
                  )}
                </ItemContent>
              </Item>
            );
          })}
        </ItemGroup>
      </CardContent>
    </Card>
  );
}

/** A level's segment in the progress bar, coloured like its badge in the progress card. */
const SEGMENT_CLASSES: Record<StepState, string> = {
  done: "bg-success",
  current: "bg-info",
  returned: "bg-warning",
  upcoming: "bg-muted",
  closed: "bg-muted-foreground/25",
};

/** "Head: Done, Head Lim, 3 December 2026, 4:05pm". */
function stepText(step: ProgressStep): string {
  return [
    `${step.label}: ${STEP_STATES[step.state].label}`,
    step.person,
    step.at ? formatDateTime(step.at) : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * 4.5 — the same progress in one table cell: the level deciding and its approver (or the
 * outcome), over a bar with one segment per level. Hovering the bar lists every level; screen
 * readers read the same list.
 */
export function ApprovalStage({
  review,
  levels,
  chain,
}: {
  review: ReviewState;
  levels: readonly ApprovalLevel[];
  chain: readonly ChainLink[];
}) {
  const { title, detail } = stageSummary(review, levels, chain);
  return (
    <div className="flex min-w-36 flex-col gap-1.5">
      <TwoLineCell strong={false} title={title} detail={detail} />
      <ApprovalBar review={review} levels={levels} chain={chain} />
    </div>
  );
}

/** 4.5 — the progress bar alone: one segment per level, every level listed on hover. */
function ApprovalBar({
  review,
  levels,
  chain,
}: {
  review: ReviewState;
  levels: readonly ApprovalLevel[];
  chain: readonly ChainLink[];
}) {
  const steps = levelSteps(review, levels, chain);
  return (
    <Tooltip>
      <TooltipTrigger
        render={<ol aria-label="Approval levels" className="flex gap-0.5" />}
      >
        {steps.map((step) => (
          <li
            key={step.key}
            className={cn(
              "h-1.5 flex-1 rounded-full",
              SEGMENT_CLASSES[step.state],
            )}
          >
            <span className="sr-only">{stepText(step)}</span>
          </li>
        ))}
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-0.5">
        {steps.map((step) => (
          <span key={step.key}>{stepText(step)}</span>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}

/** The line into a step: coloured once the step before it is done. */
const CONNECTOR_CLASSES: Record<StepState, string> = {
  done: "bg-success",
  current: "bg-border",
  returned: "bg-border",
  upcoming: "bg-border",
  closed: "bg-border",
};

/**
 * 4.5 — the review list's stepper: Submitted, then each level, as icons joined by lines, the
 * viewer's own level marked "(you)". Hovering lists every step with who and when; screen readers
 * read the same list.
 */
export function ApprovalStepper({ steps }: { steps: StepperStep[] }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <ol aria-label="Approval progress" className="flex items-start" />
        }
      >
        {steps.map((step, index) => {
          const { tone, icon } = STEP_STATES[step.state];
          return (
            <li key={step.key} className="flex items-start">
              {index > 0 && (
                <span
                  aria-hidden
                  className={cn(
                    "mt-2 h-px w-4 shrink-0",
                    CONNECTOR_CLASSES[steps[index - 1].state],
                  )}
                />
              )}
              <span className="flex min-w-14 flex-col items-center gap-1 px-1 text-center">
                <span
                  aria-hidden
                  className={cn("[&_svg]:size-4", TONE_TEXT_CLASSES[tone])}
                >
                  {icon}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "text-xs leading-tight",
                    step.state === "upcoming" || step.state === "closed"
                      ? "text-muted-foreground"
                      : "text-foreground",
                    step.mine && "font-medium",
                  )}
                >
                  {step.label}
                  {step.mine && " (you)"}
                </span>
                <span className="sr-only">
                  {stepText(step)}
                  {step.mine && ", your level"}
                </span>
              </span>
            </li>
          );
        })}
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-0.5">
        {steps.map((step) => (
          <span key={step.key}>{stepText(step)}</span>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}
