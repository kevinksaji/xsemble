"use client";

import { CircleAlertIcon, SendIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useCallback, useState } from "react";
import { toast } from "sonner";

import {
  saveDetailsAction,
  saveValuesAction,
  submitWorksheetAction,
} from "@/actions/worksheets";
import { ErrorSummary } from "@/components/common/error-summary";
import {
  TONE_SURFACE_CLASSES,
  TONE_TEXT_CLASSES,
} from "@/components/common/tone";
import { ActionBar } from "@/components/layout/action-bar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { RemarksPanel } from "@/components/worksheet/remarks-panel";
import {
  SaveStatus,
  WorksheetCard,
} from "@/components/worksheet/worksheet-card";
import { focusCell } from "@/components/worksheet/worksheet-grid";
import type { WorksheetPage } from "@/data/worksheets";
import { useServerAction } from "@/hooks/use-server-action";
import { useWorksheetAutosave } from "@/hooks/use-worksheet-autosave";
import { formatDateTime } from "@/lib/domain/deadline";
import {
  type ValueIssue,
  valueIssuesFrom,
  type WorksheetValues,
} from "@/lib/domain/worksheet";
import type { WorksheetImport } from "@/lib/domain/worksheet-import";
import { type ActionFailure, ok } from "@/lib/errors/result";
import type { Problem } from "@/lib/forms";

import { ImportValuesButton } from "./import-values";
import {
  approverInputId,
  type ChosenApprover,
  PROJECT_INPUT_ID,
  SubmissionDetailsCard,
} from "./submission-details-card";

type ImportReport = WorksheetImport & { fileName: string };

/** What the officer edits and autosaves: the values, their project and their approvers (3.4). */
type Draft = {
  values: WorksheetValues;
  project: string;
  chain: (ChosenApprover | null)[];
};

const focusById = (id: string) => () => document.getElementById(id)?.focus();

/** The input a detail's field-error path belongs to: `project`, `chain.<level>`. */
function detailInputId(path: string): string | null {
  if (path === "project") return PROJECT_INPUT_ID;
  const level = /^chain\.(\d+)$/.exec(path)?.[1];
  return level === undefined ? null : approverInputId(Number(level));
}

/**
 * 3.2–3.6 — the officer's worksheet: an autosaved draft (values, project, approvers), approval
 * progress once submitted, remarks, and submit / resubmit to the approver whose turn is next.
 */
export function OfficerWorksheet({
  view,
  progress,
}: {
  view: WorksheetPage;
  /** The approval progress card, shown once the worksheet has been submitted. */
  progress: ReactNode;
}) {
  const s = view.submission;
  const { access, review } = view;
  const levels = s.approvalLevels;
  const editable = access.canEditValues;

  // Values and details are saved separately; each save moves the revision on for the next.
  const save = useCallback(
    async (draft: Draft, saved: Draft, revision: number) => {
      let current = revision;
      if (draft.values !== saved.values) {
        const res = await saveValuesAction({
          submissionId: s.id,
          values: draft.values,
          revision: current,
        });
        if (!res.ok) return res;
        current = res.data.revision;
      }
      if (draft.project !== saved.project || draft.chain !== saved.chain) {
        const res = await saveDetailsAction({
          submissionId: s.id,
          project: draft.project,
          chain: draft.chain.map((c) => c?.id ?? null),
          revision: current,
        });
        if (!res.ok) return res;
        current = res.data.revision;
      }
      return ok({ revision: current });
    },
    [s.id],
  );
  // Why the last submit or save was refused, shown until the officer edits again (3.4).
  const [refusal, setRefusal] = useState<ActionFailure | null>(null);
  const { pending: submitting, run, report: reportFailure } = useServerAction();

  /** A refusal about the officer's input shows at its fields; anything else by its kind. */
  const showRefusal = (failure: ActionFailure) => {
    if (failure.kind !== "invalid_input") return;
    setRefusal(failure);
    const paths = Object.keys(failure.fieldErrors ?? {});
    const firstDetail = paths.map(detailInputId).find(Boolean);
    const firstCell = valueIssuesFrom(failure.fieldErrors)[0];
    if (firstDetail) focusById(firstDetail)();
    else if (firstCell) focusCell(s.fields, firstCell.fieldId);
  };

  const { draft, change, saveState, flush, revision } = useWorksheetAutosave({
    initial: {
      values: s.values,
      project: s.project ?? "",
      chain: levels.map((_, level) => {
        const link = s.chain.find((c) => c.level === level);
        return link ? { id: link.personId, name: link.name } : null;
      }),
    },
    revision: s.revision,
    save,
    onError: (failure) =>
      failure.kind === "invalid_input"
        ? showRefusal(failure)
        : reportFailure(failure),
  });
  const [report, setReport] = useState<ImportReport | null>(null);
  const issues: ValueIssue[] = valueIssuesFrom(refusal?.fieldErrors);
  const detailErrors = Object.fromEntries(
    Object.entries(refusal?.fieldErrors ?? {})
      .filter(([path]) => detailInputId(path))
      .map(([path, messages]) => [path, messages.join(" ")]),
  );

  const edit = (patch: Partial<Draft>) => {
    change(patch);
    setRefusal(null);
  };
  const onValuesChange = (values: WorksheetValues) => {
    edit({ values });
    setReport(null);
  };
  // 6.1 — the imported values fill the worksheet as an ordinary draft, to review and edit.
  const importValues = (result: WorksheetImport, fileName: string) => {
    if (result.values) {
      onValuesChange(result.values);
      toast.success(`Filled the worksheet from ${fileName}`);
    }
    setReport({ ...result, fileName });
  };

  // Save any pending edits first, then submit what was saved as one submission (3.4).
  const submit = () =>
    run(
      async () => {
        const saved = await flush();
        if (!saved.ok) return saved;
        return submitWorksheetAction({
          submissionId: s.id,
          revision: revision(),
        });
      },
      {
        success: (d) =>
          `${d.resubmitted ? "Resubmitted" : "Submitted"} to ${d.level}`,
        // Missing details and cells that block submission come back as field errors (on
        // `project`, `chain.<level>` and `values.<field id>`), shown in the summary above.
        inline: true,
        onError: showRefusal,
      },
    );

  const refusalProblems: Problem[] = refusal
    ? [
        ...Object.entries(detailErrors).map(([path, message]) => ({
          message: message ?? "",
          focus: focusById(detailInputId(path) ?? ""),
        })),
        ...issues.map((issue) => ({
          message: issue.message,
          focus: () => focusCell(s.fields, issue.fieldId),
        })),
      ]
    : [];

  const returned = review.status === "returned";
  const returnedBy =
    returned && review.currentLevel !== null
      ? levels[review.currentLevel]?.name
      : undefined;
  const lastReturnRemark = [...view.remarks]
    .reverse()
    .find(
      (r) => r.author.kind === "approver" && r.author.levelName === returnedBy,
    );
  const nextLevel =
    levels[returned ? (review.currentLevel ?? 0) : 0]?.name ?? "approval";

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {refusal &&
          (refusalProblems.length > 0 ? (
            <ErrorSummary title={refusal.message} problems={refusalProblems} />
          ) : (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>{refusal.message}</AlertDescription>
            </Alert>
          ))}
        {returned && editable && (
          <Alert className={TONE_SURFACE_CLASSES.warning}>
            <TriangleAlertIcon className={TONE_TEXT_CLASSES.warning} />
            <AlertTitle>Changes requested by {returnedBy}</AlertTitle>
            <AlertDescription>
              {lastReturnRemark ? (
                <div className="flex flex-col gap-1">
                  <p className="whitespace-pre-wrap text-foreground">
                    “{lastReturnRemark.body}”
                  </p>
                  <p className="text-xs">
                    {lastReturnRemark.authorName} ·{" "}
                    {formatDateTime(lastReturnRemark.createdAt)}
                  </p>
                </div>
              ) : (
                "See the remarks for details."
              )}{" "}
              When you resubmit, it goes straight back to {returnedBy}.
            </AlertDescription>
          </Alert>
        )}

        <WorksheetCard
          fields={s.fields}
          values={draft.values}
          officerName={s.officerName}
          onChange={editable ? onValuesChange : undefined}
          issues={issues}
          action={
            editable && (
              <ImportValuesButton fields={s.fields} onImported={importValues} />
            )
          }
          description={
            editable ? (
              <SaveStatus state={saveState} />
            ) : review.status === "in_review" ? (
              "Submitted. Your approvers review it in turn."
            ) : (
              "Read only."
            )
          }
        >
          {report && (
            <>
              {report.matched.length > 0 && (
                <Alert>
                  <AlertTitle>
                    {report.values
                      ? "Worksheet filled from"
                      : "Nothing was imported from"}{" "}
                    {report.fileName}
                  </AlertTitle>
                  <AlertDescription>
                    Review and edit them below before you submit.
                    {report.ignored.length > 0 &&
                      ` Ignored columns: ${report.ignored.join(", ")}.`}
                    {report.missing.length > 0 &&
                      ` No column for: ${report.missing.join(", ")}.`}
                  </AlertDescription>
                </Alert>
              )}
              <ErrorSummary
                tone="warning"
                title="Some of the file was not imported"
                problems={report.problems}
                limit={8}
              />
            </>
          )}
        </WorksheetCard>
      </div>

      <div className="flex flex-col gap-4">
        <SubmissionDetailsCard
          levels={levels}
          project={draft.project}
          chain={draft.chain}
          chainLocked={!access.canEditChain}
          readOnly={!access.canEditDetails}
          errors={detailErrors}
          onProjectChange={(project) => edit({ project })}
          onApproverChange={(level, approver) =>
            edit({
              chain: draft.chain.map((c, i) => (i === level ? approver : c)),
            })
          }
        />
        {review.round > 0 && progress}
        <RemarksPanel
          submissionId={s.id}
          viewerId={view.viewer.userId}
          remarks={view.remarks}
          canRemark={access.canRemark}
          placeholder="Add a note for your approvers…"
          helper={
            editable
              ? "Your remarks are shared with your approvers when you submit."
              : undefined
          }
        />
      </div>

      <ActionBar className="xl:col-span-2">
        <Button
          variant="ghost"
          render={<Link href="/worksheets" />}
          nativeButton={false}
        >
          Back to worksheets
        </Button>
        {editable && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={saveState === "saving" || saveState === "saved"}
              onClick={() =>
                run(flush, {
                  refresh: false,
                  inline: true,
                  onError: showRefusal,
                })
              }
            >
              Save changes
            </Button>
            <Button disabled={submitting} onClick={submit}>
              {submitting ? <Spinner /> : <SendIcon />}
              {returned ? `Resubmit to ${nextLevel}` : `Submit to ${nextLevel}`}
            </Button>
          </div>
        )}
      </ActionBar>
    </div>
  );
}
