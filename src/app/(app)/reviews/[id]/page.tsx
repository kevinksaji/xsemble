import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ReviewActions } from "@/app/(app)/reviews/[id]/_components/review-actions";
import { RemarksPanel } from "@/components/worksheet/remarks-panel";
import { SubmissionSummary } from "@/components/worksheet/submission-summary";
import { WorksheetCard } from "@/components/worksheet/worksheet-card";
import { worksheetQuery } from "@/data/worksheets";
import { requireUser } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Review" };

/** 4.2 — read-only review of every field (4.2: corrections go back via Return). */
export default async function ReviewPage({
  params,
}: PageProps<"/reviews/[id]">) {
  await requireUser();
  const view = await worksheetQuery((await params).id, "approver");
  if (!view) notFound();
  const s = view.submission;
  return (
    <>
      <SubmissionSummary
        view={view}
        crumbs={[{ label: "Review queue", href: "/reviews" }]}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <WorksheetCard
          fields={s.fields}
          values={s.values}
          officerName={s.officerName}
          description="Read-only. To correct anything, return it to the officer with a remark."
        />
        <RemarksPanel
          submissionId={s.id}
          viewerId={view.viewer.userId}
          remarks={view.remarks}
          canRemark={view.canRemark}
          placeholder="Write a remark for the officer…"
          helper="Optional. To return the worksheet, give the reason in the Return dialog. The officer sees your remarks once you decide."
        />
      </div>
      <ReviewActions submissionId={s.id} canDecide={view.canDecide} />
    </>
  );
}
