import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { reviewQueueQuery } from "@/data/worksheets";
import { requireUser } from "@/lib/auth/dal";

import { ReviewList } from "./_components/review-list";

export const metadata: Metadata = { title: "Reviews" };

/** 4.1 — the worksheets this person approves at some level, one card per collation request. */
export default async function ReviewsPage() {
  await requireUser();
  const items = await reviewQueueQuery();
  return (
    <>
      <PageHeader
        title="Reviews"
        description="Worksheets you approve, by collation request."
      />
      <ReviewList items={items} />
    </>
  );
}
