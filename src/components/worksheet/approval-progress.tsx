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
import type { ApprovalLevel } from "@/lib/domain/approval-levels";
import { formatDateTime } from "@/lib/domain/deadline";
import {
  type ChainLink,
  type ProgressStep,
  type ReviewState,
  stageSummary,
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
 * 4.5 — a worksheet's way through its approval chain, step by step: submitted, each level with
 * its approver, then the outcome. Shown to the officer, the approvers and the PMO.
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

/** 4.5 — the same progress in one table cell: the level deciding and its approver, or the outcome. */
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
  return <TwoLineCell strong={false} title={title} detail={detail} />;
}
