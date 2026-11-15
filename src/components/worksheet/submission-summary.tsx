import { LockIcon } from "lucide-react";
import type { ReactNode } from "react";

import { DeadlineLabel } from "@/components/common/deadline-label";
import { FactItem, FactList } from "@/components/common/key-value-item";
import { StatusBadge } from "@/components/common/status-badge";
import { type Crumb, PageHeader } from "@/components/layout/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { WorksheetView } from "@/data/worksheets";

/**
 * The header of a single worksheet, the same for every viewer: titled by its project (or, until
 * the officer names one, its request), with labelled facts beneath it (request, officer,
 * deadline). Each fact shows once, so a viewer is not told what they already know: the PMO
 * reaches the page through the request (its breadcrumb), and the officer is the viewer's own name.
 */
export function SubmissionSummary({
  view,
  crumbs,
  facts,
}: {
  view: WorksheetView;
  /** Ancestors only; the title is the current page. */
  crumbs: Crumb[];
  /** More `FactItem`s for this viewer, shown in the same row. */
  facts?: ReactNode;
}) {
  const s = view.submission;
  const role = view.viewer.role;
  return (
    <>
      {/* 3.4 — titled by the project once the officer has named it, until then by the request. */}
      <PageHeader
        crumbs={crumbs}
        title={s.project ?? s.requestName}
        actions={<StatusBadge status={s.status} />}
      >
        {s.requestDescription && (
          <p className="max-w-3xl text-sm whitespace-pre-wrap">
            {s.requestDescription}
          </p>
        )}
      </PageHeader>
      <FactList>
        {role !== "pmo" && s.project && (
          <FactItem label="Request">{s.requestName}</FactItem>
        )}
        {role !== "officer" && (
          <FactItem label="Officer">{s.officerName}</FactItem>
        )}
        <FactItem label="Deadline">
          <DeadlineLabel date={s.deadlineDate} deadlineAt={s.deadlineAt} />
        </FactItem>
        {facts}
      </FactList>
      {view.locked && (
        <Alert>
          <LockIcon />
          <AlertTitle>The deadline has passed</AlertTitle>
          <AlertDescription>
            This worksheet is locked. Undecided submissions are auto-approved at
            the deadline; empty drafts are marked not submitted.
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
