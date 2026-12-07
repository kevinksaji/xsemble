import type { Metadata } from "next";
import type { ReactNode } from "react";

import { StatCard, StatGrid } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { reviewQueueQuery } from "@/data/worksheets";
import { requireUser } from "@/lib/auth/dal";

import {
  isAwaitingMe,
  isPastRequest,
  isWithOfficer,
  isWithOtherLevels,
} from "./_components/queue-rules";
import {
  ActiveReviewTable,
  PastReviewTable,
} from "./_components/review-queue-table";

export const metadata: Metadata = { title: "Reviews" };

/**
 * 4.1 — the worksheets this person approves at some level, by collation request: active requests
 * (deadline not passed) first, past ones below.
 */
export default async function ReviewsPage() {
  await requireUser();
  const items = await reviewQueueQuery();
  const active = items.filter((i) => !isPastRequest(i));
  const past = items.filter(isPastRequest);
  const awaiting = active.filter(isAwaitingMe);
  return (
    <>
      <PageHeader
        title="Reviews"
        description="Worksheets you approve, by collation request."
      />
      <StatGrid>
        <StatCard
          label="Awaiting you"
          value={awaiting.length}
          hint="At your level now"
          tone="info"
        />
        <StatCard
          label="With other levels"
          value={active.filter(isWithOtherLevels).length}
          hint="Before or after your level"
        />
        <StatCard
          label="With officer"
          value={active.filter(isWithOfficer).length}
          hint="Not submitted yet, or returned"
          tone="warning"
        />
        <StatCard
          label="Due within 3 days"
          value={awaiting.filter((i) => i.daysLeft <= 3).length}
          hint="Auto-approved at the deadline"
          tone="danger"
        />
      </StatGrid>
      <Section
        title="Active requests"
        description="Requests whose deadline has not passed."
      >
        <ActiveReviewTable items={active} />
      </Section>
      <Section
        title="Past requests"
        description="Requests whose deadline has passed. Nothing in them needs you."
      >
        <PastReviewTable items={past} />
      </Section>
    </>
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
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}
