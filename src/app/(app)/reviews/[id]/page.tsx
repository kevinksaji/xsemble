import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ApprovalProgress } from "@/components/worksheet/approval-progress";
import { RemarksPanel } from "@/components/worksheet/remarks-panel";
import { SubmissionSummary } from "@/components/worksheet/submission-summary";
import { worksheetQuery } from "@/data/worksheets";
import { requireUser } from "@/lib/auth/dal";

import { ReviewWorksheet } from "./_components/review-worksheet";

export const metadata: Metadata = { title: "Review" };

/**
 * 4.2 — an approver's review: the worksheet (editable while it is their turn), its approval
 * progress, the remarks thread, and their decision.
 */
export default async function ReviewPage({
  params,
}: PageProps<"/reviews/[id]">) {
  await requireUser();
  const view = await worksheetQuery((await params).id, "approver");
  if (!view) notFound();
  const { submission: s, review, access } = view;
  return (
    <>
      <SubmissionSummary
        view={view}
        crumbs={[{ label: "Review queue", href: "/reviews" }]}
      />
      {/* Remount when the worksheet changes hands, so local edits never outlive a turn. */}
      <ReviewWorksheet
        key={`${s.id}:${review.status}:${review.currentLevel}:${review.round}`}
        view={view}
        aside={
          <>
            <ApprovalProgress steps={view.progress} />
            <RemarksPanel
              submissionId={s.id}
              viewerId={view.viewer.userId}
              remarks={view.remarks}
              canRemark={access.canRemark}
              placeholder="Write a remark for the officer and the other approvers…"
              helper="Optional. To return the worksheet, give the reason in the Return dialog. Your remarks are shared once you decide."
            />
          </>
        }
      />
    </>
  );
}
