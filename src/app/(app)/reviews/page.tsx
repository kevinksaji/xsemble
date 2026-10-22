import type { Metadata } from "next";

import { StatCard, StatGrid } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { InboxTable } from "@/components/worksheet/inbox-table";
import { reviewQueueQuery } from "@/data/worksheets";
import { requireUser } from "@/lib/auth/dal";
import { APPROVED, AWAITING_REVIEW } from "@/lib/domain/status";

export const metadata: Metadata = { title: "Reviews" };

export default async function ReviewsPage() {
  await requireUser();
  const items = await reviewQueueQuery();
  const awaiting = items.filter((i) => AWAITING_REVIEW.includes(i.status));
  return (
    <>
      <PageHeader
        title="Reviews"
        description="Worksheets submitted to you for approval."
      />
      <StatGrid>
        <StatCard
          label="All submissions"
          value={items.length}
          hint="Submitted to you"
        />
        <StatCard
          label="Awaiting review"
          value={awaiting.length}
          hint="Need your decision"
          tone="info"
        />
        <StatCard
          label="Approved"
          value={items.filter((i) => APPROVED.includes(i.status)).length}
          hint="Including auto-approved"
          tone="success"
        />
        <StatCard
          label="Due within 3 days"
          value={
            awaiting.filter((i) => !i.deadlinePassed && i.daysLeft <= 3).length
          }
          hint="Auto-approved at the deadline"
          tone="danger"
        />
      </StatGrid>
      <InboxTable items={items} mode="review" />
    </>
  );
}
