import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DeadlineLabel } from "@/components/common/deadline-label";
import { FactItem, FactList } from "@/components/common/key-value-item";
import { StatCard, StatGrid } from "@/components/common/stat-card";
import { RequestStatusBadge } from "@/components/common/status-badge";
import { PageHeader } from "@/components/layout/page-header";
import { DeleteRequestButton } from "@/components/requests/delete-request";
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
        actions={
          <>
            <AddOfficersButton
              requestId={request.id}
              requestRef={request.ref}
              group={groups.find((g) => g.id === request.groupId) ?? null}
              existingOfficerIds={tracking.map((t) => t.officerPersonId)}
              disabled={detail.deadlinePassed}
            />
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
      <FactList>
        <FactItem label="Deadline">
          <DeadlineLabel
            date={request.deadlineDate}
            deadlineAt={request.deadlineAt}
          />
        </FactItem>
        <FactItem label="Template">
          {request.templateName} (v{request.templateVersion})
        </FactItem>
        {/* 2.1 — the group it was sent to; officers can be added later only from this group. */}
        <FactItem label="Group">{request.groupName ?? "Deleted"}</FactItem>
      </FactList>
      <StatGrid>
        <StatCard
          label="Recipients"
          value={tracking.length}
          hint="One worksheet per officer"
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
