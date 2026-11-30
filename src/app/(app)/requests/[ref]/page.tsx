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
import { isApproved, isWithOfficer } from "@/lib/domain/review";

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
  const withOfficers = tracking.filter((t) => isWithOfficer(t.status)).length;
  const inReview = tracking.filter((t) => t.status === "in_review").length;
  const approved = tracking.filter((t) => isApproved(t.status)).length;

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
        {/* 2.1 — who approves each worksheet, in order, before it reaches the PMO. */}
        <FactItem label="Approval levels">
          {request.approvalLevels.map((l) => l.name).join(" → ")}
        </FactItem>
      </FactList>
      <StatGrid>
        <StatCard
          label="Recipients"
          value={tracking.length}
          hint="One worksheet per officer"
        />
        <StatCard
          label="Not submitted / returned"
          value={withOfficers}
          hint="With officers"
          tone="warning"
        />
        <StatCard
          label="In review"
          value={inReview}
          hint="With approvers, level by level"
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
        approvalLevels={request.approvalLevels}
        masterRows={masterRows}
        tracking={tracking}
      />
    </>
  );
}
