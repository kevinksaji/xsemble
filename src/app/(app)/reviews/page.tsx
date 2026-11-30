import type { Metadata } from "next";

import { StatCard, StatGrid } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { reviewQueueQuery } from "@/data/worksheets";
import { requireUser } from "@/lib/auth/dal";

import { isApprovedByMe, isAwaitingMe } from "./_components/queue-rules";
import { ReviewQueueTable } from "./_components/review-queue-table";

export const metadata: Metadata = { title: "Reviews" };

/** 4.1 — the worksheets this person approves at some level, grouped by template. */
export default async function ReviewsPage() {
  await requireUser();
  const items = await reviewQueueQuery();
  const awaiting = items.filter(isAwaitingMe);
  return (
    <>
      <PageHeader
        title="Reviews"
        description="Worksheets you approve at one level of their approval chain."
      />
      <StatGrid>
        <StatCard
          label="All submissions"
          value={items.length}
          hint="You are one of their approvers"
        />
        <StatCard
          label="Awaiting you"
          value={awaiting.length}
          hint="At your level now"
          tone="info"
        />
        <StatCard
          label="Approved by you"
          value={items.filter(isApprovedByMe).length}
          hint="At your level"
          tone="success"
        />
        <StatCard
          label="Due within 3 days"
          value={awaiting.filter((i) => i.daysLeft <= 3).length}
          hint="Auto-approved at the deadline"
          tone="danger"
        />
      </StatGrid>
      <ReviewQueueTable items={items} />
    </>
  );
}
