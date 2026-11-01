import type { Metadata } from "next";

import { StatCard, StatGrid } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { InboxTable } from "@/components/worksheet/inbox-table";
import { officerInboxQuery } from "@/data/worksheets";
import { requireUser } from "@/lib/auth/dal";
import { AWAITING_REVIEW } from "@/lib/domain/status";

export const metadata: Metadata = { title: "Worksheets" };

export default async function MyRequestsPage() {
  await requireUser();
  const items = await officerInboxQuery();
  return (
    <>
      <PageHeader
        title="Worksheets"
        description="Worksheets assigned to you, one per request."
      />
      <StatGrid>
        <StatCard
          label="All requests"
          value={items.length}
          hint="Requests received"
        />
        <StatCard
          label="Needs attention"
          value={
            items.filter((i) => i.status === "returned" && !i.deadlinePassed)
              .length
          }
          hint="Returned for changes"
          tone="warning"
        />
        <StatCard
          label="Drafts"
          value={
            items.filter((i) => i.status === "draft" && !i.deadlinePassed)
              .length
          }
          hint="Not yet submitted"
        />
        <StatCard
          label="Awaiting review"
          value={items.filter((i) => AWAITING_REVIEW.includes(i.status)).length}
          hint="Submitted to approver"
          tone="info"
        />
      </StatGrid>
      <InboxTable items={items} mode="officer" />
    </>
  );
}
