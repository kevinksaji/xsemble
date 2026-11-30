import type { Metadata } from "next";

import { StatCard, StatGrid } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { officerInboxQuery } from "@/data/worksheets";
import { requireUser } from "@/lib/auth/dal";

import { OfficerInboxTable } from "./_components/officer-inbox-table";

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
          label="In review"
          value={items.filter((i) => i.status === "in_review").length}
          hint="With your approvers"
          tone="info"
        />
      </StatGrid>
      <OfficerInboxTable items={items} />
    </>
  );
}
