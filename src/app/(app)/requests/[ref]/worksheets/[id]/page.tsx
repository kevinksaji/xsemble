import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FactItem } from "@/components/common/key-value-item";
import { RemarksPanel } from "@/components/worksheet/remarks-panel";
import { SubmissionSummary } from "@/components/worksheet/submission-summary";
import { WorksheetCard } from "@/components/worksheet/worksheet-card";
import { worksheetQuery } from "@/data/worksheets";
import { requirePmo } from "@/lib/auth/dal";
import { formatDateTime } from "@/lib/domain/deadline";

export const metadata: Metadata = { title: "Worksheet" };

const when = (at: Date | null) => (at ? formatDateTime(at) : "—");

/** 2.5 — PMO follow-up view of one submission (read-only). */
export default async function PmoWorksheetPage({
  params,
}: PageProps<"/requests/[ref]/worksheets/[id]">) {
  await requirePmo();
  const { ref, id } = await params;
  const view = await worksheetQuery(id, "pmo");
  if (!view || view.submission.requestRef !== ref) notFound();
  const s = view.submission;
  return (
    <>
      <SubmissionSummary
        view={view}
        crumbs={[
          { label: "Requests", href: "/requests" },
          { label: s.requestName, href: `/requests/${ref}` },
        ]}
        facts={
          <>
            <FactItem label="Approving Officer">
              {s.approverName ?? "—"}
            </FactItem>
            <FactItem label="Last submitted">
              {when(s.lastSubmittedAt)}
            </FactItem>
            {s.decidedAt && (
              <FactItem
                label={
                  s.status === "auto_approved" ? "Auto-approved" : "Approved"
                }
              >
                {formatDateTime(s.decidedAt)}
              </FactItem>
            )}
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <WorksheetCard
          fields={s.fields}
          values={s.values}
          officerName={s.officerName}
        />
        <RemarksPanel
          submissionId={s.id}
          viewerId={view.viewer.userId}
          remarks={view.remarks}
          canRemark={false}
          placeholder=""
          hideComposer
        />
      </div>
    </>
  );
}
