import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { OfficerWorksheet } from "@/app/(app)/worksheets/[id]/_components/officer-worksheet";
import { SubmissionSummary } from "@/components/worksheet/submission-summary";
import { worksheetQuery } from "@/data/worksheets";
import { requireUser } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Worksheet" };

export default async function OfficerWorksheetPage({
  params,
}: PageProps<"/worksheets/[id]">) {
  await requireUser();
  const view = await worksheetQuery((await params).id, "officer");
  if (!view) notFound();
  return (
    <>
      <SubmissionSummary
        view={view}
        crumbs={[{ label: "Worksheets", href: "/worksheets" }]}
      />
      {/* Remount on status change so local draft state never outlives a submit / return. */}
      <OfficerWorksheet
        key={`${view.submission.id}:${view.submission.status}`}
        view={view}
      />
    </>
  );
}
