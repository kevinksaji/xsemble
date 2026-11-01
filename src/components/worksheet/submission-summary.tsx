import { LockIcon } from "lucide-react";
import { Fragment, type ReactNode } from "react";

import { DeadlineLabel } from "@/components/common/deadline-label";
import { StatusBadge } from "@/components/common/status-badge";
import { type Crumb, PageHeader } from "@/components/layout/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import type { WorksheetView } from "@/data/worksheets";

/**
 * The header of a single worksheet, the same for every viewer: titled by its project (or, until
 * the officer names one, its request), with the request, the officer and the deadline beneath it.
 * Each fact shows once, so a viewer is not told what they already know: the PMO reaches the page through the request (its breadcrumb), and the
 * officer is the viewer's own name.
 */
export function SubmissionSummary({
  view,
  crumbs,
}: {
  view: WorksheetView;
  /** Ancestors only; the title is the current page. */
  crumbs: Crumb[];
}) {
  const s = view.submission;
  const role = view.viewer.role;
  // 3.4 — titled by the project once the officer has named it, until then by the request.
  const details: ReactNode[] = [
    role !== "pmo" && s.project && s.requestName,
    role !== "officer" && s.officerName,
    <DeadlineLabel
      key="deadline"
      date={s.deadlineDate}
      deadlineAt={s.deadlineAt}
    />,
  ].filter(Boolean);
  return (
    <>
      <PageHeader
        crumbs={crumbs}
        title={s.project ?? s.requestName}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {details.map((d, i) => (
              <Fragment key={i}>
                {i > 0 && (
                  <Separator orientation="vertical" className="h-3.5" />
                )}
                {d}
              </Fragment>
            ))}
          </span>
        }
        actions={<StatusBadge status={s.status} />}
      >
        {s.requestDescription && (
          <p className="max-w-3xl text-sm whitespace-pre-wrap">
            {s.requestDescription}
          </p>
        )}
      </PageHeader>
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
