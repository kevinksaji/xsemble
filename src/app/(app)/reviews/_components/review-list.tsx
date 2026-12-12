"use client";

import { type ReactNode, useState } from "react";

import { DataTableToolbar } from "@/components/common/data-table";
import { ErrorSummary } from "@/components/common/error-summary";
import { FilterSelect } from "@/components/common/filter-select";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import type { QueueRow } from "@/data/worksheets";
import { errorMessage } from "@/lib/errors/catalog";

import { type BulkApproveResult, worksheets } from "./approve-selected";
import {
  isAwaitingMe,
  matchesSearch,
  matchesStatus,
  requestCards,
  STATUS_BUCKETS,
  type StatusBucket,
} from "./queue-rules";
import { ActiveRequestCard, PastRequestCard } from "./request-card";

const BUCKET_LABELS: Record<StatusBucket, string> = {
  all: "All statuses",
  mine: "Awaiting you",
  others: "With other levels",
  officer: "With officer",
  approved: "Approved",
};

const STATUS_OPTIONS = STATUS_BUCKETS.map((value) => ({
  value,
  label: BUCKET_LABELS[value],
}));

const isStatusBucket = (value: string): value is StatusBucket =>
  (STATUS_BUCKETS as readonly string[]).includes(value);

/** 4.4 — what a bulk approval left out, listed with why above the cards. */
type Skipped = { approved: number; problems: string[]; key: number };

/**
 * 4.1 — the approver's review list: one search and Status filter over every request, then a card
 * per collation request — active ones (deadline not passed) first, soonest deadline first, past
 * ones below, closed. A card with nothing matching is hidden.
 * 4.4 — ticked worksheets are approved from their card. Changing the search or the filter clears
 * every tick, so a worksheet the viewer can no longer see is never approved.
 */
export function ReviewList({ items }: { items: QueueRow[] }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusBucket>("all");
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [skipped, setSkipped] = useState<Skipped | null>(null);

  const visible = items.filter(
    (i) => matchesSearch(i, search) && matchesStatus(i, status),
  );
  const cards = requestCards(visible);
  const active = cards.filter((c) => !c.past);
  const past = cards.filter((c) => c.past);
  const awaitingCount = items.filter(isAwaitingMe).length;
  const filtered = search.trim() !== "" || status !== "all";

  // Only worksheets still awaiting the viewer stay ticked, e.g. after the list refreshes.
  const awaitingIds = new Set(visible.filter(isAwaitingMe).map((i) => i.id));
  const selected = new Set([...ticked].filter((id) => awaitingIds.has(id)));

  /** Wraps a filter's setter so that changing the filter also clears the ticks. */
  const clearingTicks =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setTicked(new Set());
    };

  /** 4.4 — all approved: the toast says so. Some skipped: list them, with why, above the cards. */
  const reportApproved = ({ approved, skipped }: BulkApproveResult) => {
    setTicked(new Set());
    if (skipped.length === 0) return setSkipped(null);
    const byId = new Map(items.map((i) => [i.id, i]));
    setSkipped({
      approved: approved.length,
      problems: skipped.map(({ id, code }) => {
        const row = byId.get(id);
        const which = row ? `${row.officerName}, ${row.requestName}: ` : "";
        return `${which}${errorMessage(code)}`;
      }),
      key: Date.now(),
    });
  };

  if (items.length === 0)
    return (
      <ListEmpty
        title="Nothing to review"
        description="Worksheets appear here once an officer names you as an approver."
      />
    );

  return (
    <div className="flex flex-col gap-6">
      {skipped && (
        <ErrorSummary
          tone="warning"
          title={`${
            skipped.approved > 0
              ? `Approved ${worksheets(skipped.approved)}.`
              : "No worksheets were approved."
          } ${skipped.problems.length} could not be approved.`}
          problems={skipped.problems}
          focusKey={skipped.key}
        />
      )}
      <DataTableToolbar
        search={search}
        onSearchChange={clearingTicks(setSearch)}
        placeholder="Search request, officer, project or group"
        onReset={
          filtered
            ? () => {
                setSearch("");
                setStatus("all");
                setTicked(new Set());
              }
            : undefined
        }
      >
        <FilterSelect
          value={status}
          onChange={clearingTicks((v: string) =>
            setStatus(isStatusBucket(v) ? v : "all"),
          )}
          options={STATUS_OPTIONS}
          label="Status"
        />
      </DataTableToolbar>

      <Section
        title="Active collation requests"
        description={
          awaitingCount === 0
            ? "Nothing needs your attention."
            : `${worksheets(awaitingCount)} ${awaitingCount === 1 ? "needs" : "need"} your attention.`
        }
      >
        {active.length === 0 ? (
          <ListEmpty
            description={
              filtered
                ? "No active request has a worksheet that matches."
                : "No active requests."
            }
          />
        ) : (
          active.map((card) => (
            <ActiveRequestCard
              key={card.ref}
              card={card}
              selected={selected}
              onSelectedChange={setTicked}
              onApproved={reportApproved}
            />
          ))
        )}
      </Section>

      <Section
        title="Past collation requests"
        description="Closed. Nothing in them needs you."
      >
        {past.length === 0 ? (
          <ListEmpty
            description={
              filtered
                ? "No past request has a worksheet that matches."
                : "No past requests yet."
            }
          />
        ) : (
          past.map((card) => <PastRequestCard key={card.ref} card={card} />)
        )}
      </Section>
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function ListEmpty({
  title,
  description,
}: {
  title?: string;
  description: string;
}) {
  return (
    <Empty className="border">
      <EmptyHeader>
        {title && <EmptyTitle>{title}</EmptyTitle>}
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
