import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ApprovalProgress } from "@/components/worksheet/approval-progress";
import { SubmissionSummary } from "@/components/worksheet/submission-summary";
import { worksheetQuery } from "@/data/worksheets";
import { requireUser } from "@/lib/auth/dal";

import { OfficerWorksheet } from "./_components/officer-worksheet";

export const metadata: Metadata = { title: "Worksheet" };

/** 3.2–3.6 — the officer's own worksheet. */
export default async function OfficerWorksheetPage({
  params,
}: PageProps<"/worksheets/[id]">) {
  await requireUser();
  const view = await worksheetQuery((await params).id, "officer");
  if (!view) notFound();
  const { submission: s, review } = view;
  return (
    <>
      <SubmissionSummary
        view={view}
        crumbs={[{ label: "Worksheets", href: "/worksheets" }]}
      />
      {/* Remount when the worksheet changes hands, so local draft state never outlives a turn. */}
      <OfficerWorksheet
        key={`${s.id}:${review.status}:${review.currentLevel}:${review.round}`}
        view={view}
        progress={<ApprovalProgress steps={view.progress} />}
      />
    </>
  );
}
