import { DownloadIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DeadlineLabel } from "@/components/common/deadline-label";
import { StatCard, StatGrid } from "@/components/common/stat-card";
import { RequestStatusBadge } from "@/components/common/status-badge";
import { PageHeader } from "@/components/layout/page-header";
import { DeleteRequestButton } from "@/components/requests/delete-request";
import { Button } from "@/components/ui/button";
import { listGroupsQuery } from "@/data/groups";
import { getRequestDetailQuery } from "@/data/requests";
import { requirePmo } from "@/lib/auth/dal";
import { APPROVED, AWAITING_REVIEW, WITH_OFFICER } from "@/lib/domain/status";

import { AddOfficersButton } from "./_components/add-officers";
import { RequestTabs } from "./_components/request-tabs";

export const metadata: Metadata = { title: "Request" };

export default async function RequestDetailPage({
  params,
}: PageProps<"/requests/[ref]">) {
  await requirePmo();
  const { ref } = await params;
  const [detail, groups] = await Promise.all([
    getRequestDetailQuery(ref),
    listGroupsQuery(),
  ]);
  if (!detail) notFound();
  const { request, tracking, masterRows, status } = detail;
  const notSubmitted = tracking.filter((t) =>
    WITH_OFFICER.includes(t.status),
  ).length;
  const awaiting = tracking.filter((t) =>
    AWAITING_REVIEW.includes(t.status),
  ).length;
  const approved = tracking.filter((t) => APPROVED.includes(t.status)).length;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Requests", href: "/requests" }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {request.name}
            <RequestStatusBadge status={status} />
          </span>
        }
        description={
          <span className="flex flex-wrap gap-x-2">
            <DeadlineLabel
              date={request.deadlineDate}
              deadlineAt={request.deadlineAt}
            />
            <span>
              · {request.templateName} (v{request.templateVersion})
            </span>
            {request.groupName && <span>· {request.groupName}</span>}
          </span>
        }
        actions={
          <>
            <AddOfficersButton
              requestId={request.id}
              requestRef={request.ref}
              group={groups.find((g) => g.id === request.groupId) ?? null}
              existingProjects={tracking.map((t) => t.project)}
              disabled={detail.deadlinePassed}
            />
            <Button
              variant="outline"
              render={<a href={`/api/requests/${request.ref}/export`} />}
              nativeButton={false}
            >
              <DownloadIcon />
              Download
            </Button>
            <DeleteRequestButton
              request={{
                ref: request.ref,
                name: request.name,
                worksheets: tracking.length,
                approved,
              }}
            />
          </>
        }
      >
        {request.description && (
          <p className="max-w-3xl text-sm whitespace-pre-wrap">
            {request.description}
          </p>
        )}
      </PageHeader>
      <StatGrid>
        <StatCard
          label="Recipients"
          value={tracking.length}
          hint="One worksheet per officer per project"
        />
        <StatCard
          label="Not submitted / returned"
          value={notSubmitted}
          hint="With officers"
          tone="warning"
        />
        <StatCard
          label="Awaiting approval"
          value={awaiting}
          hint="With approving officers"
          tone="info"
        />
        <StatCard
          label="Approved"
          value={approved}
          hint="Including auto-approved"
          tone="success"
        />
      </StatGrid>
      <RequestTabs
        requestRef={request.ref}
        fields={request.fields}
        masterRows={masterRows}
        tracking={tracking}
      />
    </>
  );
}
