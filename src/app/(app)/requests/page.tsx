import type { Metadata } from "next";

import { StatCard, StatGrid } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { listRequestsQuery } from "@/data/requests";
import { listTemplatesQuery } from "@/data/templates";
import { requirePmo } from "@/lib/auth/dal";

import { NewRequestMenu } from "./_components/new-request-menu";
import { RequestsTable } from "./_components/requests-table";

export const metadata: Metadata = { title: "Collation Requests" };

export default async function RequestsPage() {
  await requirePmo();
  const [requests, templates] = await Promise.all([
    listRequestsQuery(),
    listTemplatesQuery(),
  ]);
  const count = (s: string) => requests.filter((r) => r.status === s).length;
  return (
    <>
      <PageHeader
        title="Collation Requests"
        actions={<NewRequestMenu hasTemplates={templates.length > 0} />}
      />
      <StatGrid>
        <StatCard
          label="All requests"
          value={requests.length}
          hint="All collation requests"
        />
        <StatCard
          label="In progress"
          value={count("in_progress")}
          hint="Awaiting responses"
          tone="info"
        />
        <StatCard
          label="Completed"
          value={count("completed")}
          hint="Fully approved"
          tone="success"
        />
        <StatCard
          label="Overdue"
          value={count("overdue")}
          hint="Past deadline"
          tone="danger"
        />
      </StatGrid>
      <RequestsTable
        requests={requests.map((r) => ({
          ref: r.ref,
          name: r.name,
          templateName: r.templateName,
          deadlineDate: r.deadlineDate,
          deadlineAt: r.deadlineAt,
          createdAt: r.createdAt,
          status: r.status,
          progress: r.progress,
          deadlinePassed: r.deadlinePassed,
          daysLeft: r.daysLeft,
        }))}
      />
    </>
  );
}
