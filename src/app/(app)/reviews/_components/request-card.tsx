"use client";

import { ChevronRightIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { DataTable, type RowExpansion } from "@/components/common/data-table";
import { ToneBadge } from "@/components/common/tone";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Progress, ProgressLabel } from "@/components/ui/progress";
import type { QueueRow } from "@/data/worksheets";
import { formatDate } from "@/lib/domain/deadline";
import { cn } from "@/lib/utils";

import {
  ApproveSelectedButton,
  type BulkApproveResult,
} from "./approve-selected";
import { QUEUE_COLUMNS } from "./queue-columns";
import {
  isAwaitingMe,
  type RequestCard as Request,
  requestProgress,
  timeLeft,
} from "./queue-rules";
import { RowPreview } from "./row-preview";

/** Within this many days, the time left shows red. */
const DUE_SOON_DAYS = 3;

/**
 * 4.2 — a submitted worksheet opens in place, read-only. A draft never does: the queue sends its
 * values as null (4.1).
 */
const expansion: RowExpansion<QueueRow> = {
  canExpand: (i) => i.values !== null,
  render: (i) => <RowPreview row={i} />,
  label: (i) => `Show ${i.officerName}'s worksheet`,
};

/**
 * 4.1 — an active collation request: whose group it went to, its deadline and the time left, how
 * many of the viewer's worksheets in it are fully approved, and a table of them filling the card.
 * Open at first; closing it clears its ticks, so a hidden worksheet is never approved. Worksheets
 * awaiting the viewer can be ticked; once any are, **Approve selected (N)** appears in the
 * header (4.4).
 */
export function ActiveRequestCard({
  card,
  selected,
  onSelectedChange,
  onApproved,
}: {
  card: Request<QueueRow>;
  /** Ticked worksheet ids, across the page: only this card's are used. */
  selected: ReadonlySet<string>;
  onSelectedChange: (next: ReadonlySet<string>) => void;
  onApproved: (result: BulkApproveResult) => void;
}) {
  const ticked = card.rows.filter((i) => isAwaitingMe(i) && selected.has(i.id));
  /** Closing the card drops its own ticks; other cards keep theirs. */
  const untickCard = () => {
    const mine = new Set(card.rows.map((i) => i.id));
    onSelectedChange(new Set([...selected].filter((id) => !mine.has(id))));
  };
  return (
    <CollapsibleRequestCard
      card={card}
      defaultOpen
      onClose={untickCard}
      badge={<ToneBadge tone="info">Open</ToneBadge>}
      deadline={
        <>
          {formatDate(card.deadlineDate)}{" "}
          <ToneBadge
            tone={card.daysLeft <= DUE_SOON_DAYS ? "danger" : "neutral"}
          >
            {timeLeft(card.daysLeft)}
          </ToneBadge>
        </>
      }
      action={
        ticked.length > 0 && (
          <ApproveSelectedButton rows={ticked} onDone={onApproved} />
        )
      }
    >
      <DataTable
        variant="flush"
        columns={QUEUE_COLUMNS}
        data={card.rows}
        getRowId={(i) => i.id}
        paginated={false}
        expansion={expansion}
        selection={{
          // The table adds and removes its own rows' ids, keeping other cards' ticks.
          selected,
          onChange: onSelectedChange,
          canSelect: isAwaitingMe,
          label: (i) => `Select ${i.officerName}'s worksheet`,
          allLabel: `Select every worksheet awaiting you in ${card.name}`,
        }}
      />
    </CollapsibleRequestCard>
  );
}

/**
 * 4.1 — a past collation request (deadline passed): closed until opened, with nothing to tick or
 * approve. Submitted worksheets still open in place, read-only.
 */
export function PastRequestCard({ card }: { card: Request<QueueRow> }) {
  return (
    <CollapsibleRequestCard
      card={card}
      badge={<ToneBadge tone="neutral">Closed</ToneBadge>}
      deadline={formatDate(card.deadlineDate)}
    >
      <DataTable
        variant="flush"
        columns={QUEUE_COLUMNS}
        data={card.rows}
        getRowId={(i) => i.id}
        paginated={false}
        expansion={expansion}
      />
    </CollapsibleRequestCard>
  );
}

/**
 * 4.1 — the frame both kinds of request card share: a shadcn `Collapsible` card whose name opens
 * and closes it, its group and deadline beneath, "N of M fully approved" (and any `action`) at
 * the top right, and its table filling the card while open.
 */
function CollapsibleRequestCard({
  card,
  badge,
  deadline,
  action,
  defaultOpen = false,
  onClose,
  children,
}: {
  card: Request<QueueRow>;
  badge: ReactNode;
  deadline: ReactNode;
  action?: ReactNode;
  defaultOpen?: boolean;
  /** Runs when the card is closed. */
  onClose?: () => void;
  /** The table. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Collapsible
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) onClose?.();
      }}
      // Open, the table fills the card down to its bottom edge.
      render={<Card className={cn(open && "pb-0")} />}
    >
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <CollapsibleTrigger
            render={<Button variant="ghost" size="sm" className="-ml-2" />}
          >
            <ChevronRightIcon
              aria-hidden
              className={cn("transition-transform", open && "rotate-90")}
            />
            {card.name}
          </CollapsibleTrigger>
          {badge}
        </CardTitle>
        <CardDescription>
          <RequestFacts group={card.groupName}>{deadline}</RequestFacts>
        </CardDescription>
        <CardAction className="flex items-center gap-4">
          <ApprovedProgress rows={card.rows} />
          {action}
        </CardAction>
      </CardHeader>
      <CollapsibleContent render={<CardContent className="px-0" />}>
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}

/** A request's group and deadline, each with its label (a description list). */
function RequestFacts({
  group,
  children,
}: {
  group: string | null;
  /** The deadline. */
  children: ReactNode;
}) {
  return (
    <dl className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <div className="flex items-center gap-1">
        <dt>Group:</dt>
        <dd className="text-foreground">{group ?? "Group deleted"}</dd>
      </div>
      <div className="flex items-center gap-1">
        <dt>Deadline:</dt>
        <dd className="flex items-center gap-2 text-foreground">{children}</dd>
      </div>
    </dl>
  );
}

/** 4.1 — "3 of 4 fully approved", over a short green bar. */
function ApprovedProgress({ rows }: { rows: readonly QueueRow[] }) {
  const { approved, total } = requestProgress(rows);
  return (
    <Progress
      value={total === 0 ? 0 : (approved / total) * 100}
      className="w-56 gap-2 [&_[data-slot=progress-indicator]]:bg-success"
    >
      <ProgressLabel className="font-normal text-muted-foreground">
        <span className="font-medium text-foreground">
          {approved} of {total}
        </span>{" "}
        fully approved
      </ProgressLabel>
    </Progress>
  );
}
