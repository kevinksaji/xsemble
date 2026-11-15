"use client";

import {
  CheckIcon,
  CircleAlertIcon,
  CloudIcon,
  SendIcon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";

import {
  saveWorksheetAction,
  searchApproversAction,
  submitWorksheetAction,
} from "@/actions/worksheets";
import { ErrorSummary } from "@/components/common/error-summary";
import { FactItem, FactList } from "@/components/common/key-value-item";
import { PersonPicker } from "@/components/common/person-picker";
import {
  TONE_SURFACE_CLASSES,
  TONE_TEXT_CLASSES,
} from "@/components/common/tone";
import { ActionBar } from "@/components/layout/action-bar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { RemarksPanel } from "@/components/worksheet/remarks-panel";
import {
  focusCell,
  WorksheetGrid,
} from "@/components/worksheet/worksheet-grid";
import type { WorksheetView } from "@/data/worksheets";
import { callAction, useServerAction } from "@/hooks/use-server-action";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes-warning";
import { formatDateTime } from "@/lib/domain/deadline";
import { AWAITING_REVIEW } from "@/lib/domain/status";
import {
  type ValueIssue,
  valueIssuesFrom,
  type WorksheetValues,
} from "@/lib/domain/worksheet";
import type { WorksheetImport } from "@/lib/domain/worksheet-import";
import type { ActionFailure, ActionResult } from "@/lib/errors/result";
import type { Problem } from "@/lib/forms";
import { cn } from "@/lib/utils";

import { ImportValuesButton } from "./import-values";

type SaveState = "saved" | "dirty" | "saving" | "error";

type ImportReport = WorksheetImport & { fileName: string };

/** What the officer edits and autosaves: the values, plus their project and Approving Officer (3.4). */
type Draft = {
  values: WorksheetValues;
  project: string;
  approver: { id: string; name: string } | null;
};

const AUTOSAVE_MS = 1200;

const PROJECT_INPUT_ID = "worksheet-project";
const APPROVER_INPUT_ID = "worksheet-approver";

const focusById = (id: string) => () => document.getElementById(id)?.focus();

/** A draft as the save and submit actions take it. */
const payload = (d: Draft) => ({
  values: d.values,
  project: d.project.trim() || null,
  approverPersonId: d.approver?.id ?? null,
});

/** 3.2–3.6 — the officer's worksheet: autosaved draft, remarks, AO selection, submit / resubmit. */
export function OfficerWorksheet({ view }: { view: WorksheetView }) {
  const s = view.submission;
  const editable = view.officerCanEdit;
  const [draft, setDraft] = useState<Draft>({
    values: s.values,
    project: s.project ?? "",
    approver:
      s.approverPersonId && s.approverName
        ? { id: s.approverPersonId, name: s.approverName }
        : null,
  });
  // 3.4 — the AO is fixed once the worksheet has been submitted; a returned one goes back to them.
  const approverLocked = s.lastSubmittedAt !== null;
  // Why the last submit was refused, shown above the grid until the officer edits again (3.4).
  const [refusal, setRefusal] = useState<ActionFailure | null>(null);
  const issues: ValueIssue[] = valueIssuesFrom(refusal?.fieldErrors);
  const detailError = (path: "project" | "approverPersonId") =>
    refusal?.fieldErrors?.[path]?.join(" ");
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [report, setReport] = useState<ImportReport | null>(null);
  const { pending: submitting, run, report: reportFailure } = useServerAction();
  const revision = useRef(s.revision);
  const latest = useRef(draft);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<Promise<unknown> | null>(null);

  const persist = useCallback(async (): Promise<
    ActionResult<{ revision: number }>
  > => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (inflight.current) await inflight.current;
    const snapshot = latest.current;
    setSaveState("saving");
    const saving = callAction(() =>
      saveWorksheetAction({
        submissionId: s.id,
        ...payload(snapshot),
        revision: revision.current,
      }),
    ).then((res) => {
      if (!res.ok) setSaveState("error");
      else {
        revision.current = res.data.revision;
        setSaveState(latest.current === snapshot ? "saved" : "dirty");
      }
      return res;
    });
    inflight.current = saving;
    const res = await saving;
    inflight.current = null;
    return res;
  }, [s.id]);

  /** Applies an edit and autosaves it shortly after the last one. */
  const change = (patch: Partial<Draft>) => {
    const next = { ...latest.current, ...patch };
    setDraft(next);
    latest.current = next;
    setSaveState("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(
      () => void persist().then((res) => !res.ok && reportFailure(res)),
      AUTOSAVE_MS,
    );
    setRefusal(null);
  };

  const onValuesChange = (values: WorksheetValues) => {
    change({ values });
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

  // Ask before leaving the page with edits that aren't saved yet.
  useUnsavedChangesWarning(saveState === "dirty" || saveState === "saving");

  // Save any pending edits first, then submit everything as one submission (3.4).
  const submit = () =>
    run(
      async () => {
        if (saveState !== "saved") {
          const saved = await persist();
          if (!saved.ok) return saved;
        }
        return submitWorksheetAction({
          submissionId: s.id,
          ...payload(latest.current),
          revision: revision.current,
        });
      },
      {
        success: (d) =>
          d.status === "resubmitted"
            ? "Resubmitted to your Approving Officer"
            : "Submitted to your Approving Officer",
        // Missing details and cells that block submission come back as field errors (on
        // `project`, `approverPersonId` and `values.<field id>`), shown in the summary below.
        inline: true,
        onError: (failure) => {
          if (failure.kind !== "invalid_input") return;
          setRefusal(failure);
          const first = failure.fieldErrors?.project
            ? PROJECT_INPUT_ID
            : failure.fieldErrors?.approverPersonId
              ? APPROVER_INPUT_ID
              : null;
          const firstCell = valueIssuesFrom(failure.fieldErrors)[0];
          if (first) focusById(first)();
          else if (firstCell) focusCell(s.fields, firstCell.fieldId);
        },
      },
    );

  const refusalProblems: Problem[] = refusal
    ? [
        ...(["project", "approverPersonId"] as const).flatMap((path) => {
          const message = detailError(path);
          const id = path === "project" ? PROJECT_INPUT_ID : APPROVER_INPUT_ID;
          return message ? [{ message, focus: focusById(id) }] : [];
        }),
        ...issues.map((issue) => ({
          message: issue.message,
          focus: () => focusCell(s.fields, issue.fieldId),
        })),
      ]
    : [];

  const lastAoRemark = [...view.remarks]
    .reverse()
    .find((r) => r.authorRole === "approver");
  const returned = s.status === "returned";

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
            <AlertTitle>Changes requested</AlertTitle>
            <AlertDescription>
              {lastAoRemark ? (
                <div className="flex flex-col gap-1">
                  <p className="whitespace-pre-wrap text-foreground">
                    “{lastAoRemark.body}”
                  </p>
                  <p className="text-xs">
                    {lastAoRemark.authorName} ·{" "}
                    {formatDateTime(lastAoRemark.createdAt)}
                  </p>
                </div>
              ) : (
                "Your Approving Officer returned this worksheet. See the remarks for details."
              )}
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader>
            {editable && (
              <CardAction>
                <ImportValuesButton
                  fields={s.fields}
                  onImported={importValues}
                />
              </CardAction>
            )}
            <CardTitle>Worksheet</CardTitle>
            <CardDescription className="flex items-center gap-1.5">
              {editable ? (
                <>
                  {saveState === "saving" && (
                    <>
                      <Spinner className="size-3" /> Saving…
                    </>
                  )}
                  {saveState === "saved" && (
                    <>
                      <CheckIcon
                        className={cn("size-3.5", TONE_TEXT_CLASSES.success)}
                      />{" "}
                      Autosaved
                    </>
                  )}
                  {saveState === "dirty" && (
                    <>
                      <CloudIcon className="size-3.5" /> Unsaved changes
                    </>
                  )}
                  {saveState === "error" && (
                    <span className="text-destructive">Not saved</span>
                  )}
                </>
              ) : AWAITING_REVIEW.includes(s.status) ? (
                "Submitted — waiting for your Approving Officer."
              ) : (
                "Read only."
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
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
            <WorksheetGrid
              fields={s.fields}
              values={draft.values}
              officer={{ name: s.officerName }}
              onChange={editable ? onValuesChange : undefined}
              issues={issues}
            />
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-4">
        {editable ? (
          <Card>
            <CardHeader>
              <CardTitle>Submission details</CardTitle>
              <CardDescription>
                Needed before you submit. Saved with your worksheet.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <Field data-invalid={Boolean(detailError("project"))}>
                  <FieldLabel htmlFor={PROJECT_INPUT_ID}>Project</FieldLabel>
                  <Input
                    id={PROJECT_INPUT_ID}
                    value={draft.project}
                    maxLength={300}
                    placeholder="For example, HR Portal 2"
                    aria-invalid={Boolean(detailError("project")) || undefined}
                    aria-describedby={
                      detailError("project")
                        ? `${PROJECT_INPUT_ID}-error`
                        : undefined
                    }
                    onChange={(e) => change({ project: e.target.value })}
                  />
                  {detailError("project") && (
                    <FieldError id={`${PROJECT_INPUT_ID}-error`}>
                      {detailError("project")}
                    </FieldError>
                  )}
                </Field>
                <Field data-invalid={Boolean(detailError("approverPersonId"))}>
                  <FieldLabel htmlFor={APPROVER_INPUT_ID}>
                    Approving Officer
                  </FieldLabel>
                  <PersonPicker
                    id={APPROVER_INPUT_ID}
                    search={searchApproversAction}
                    value={draft.approver}
                    placeholder="Search by name or email"
                    disabled={approverLocked}
                    aria-invalid={Boolean(detailError("approverPersonId"))}
                    aria-describedby={`${APPROVER_INPUT_ID}-description${
                      detailError("approverPersonId")
                        ? ` ${APPROVER_INPUT_ID}-error`
                        : ""
                    }`}
                    onPick={(p) =>
                      change({ approver: { id: p.id, name: p.name } })
                    }
                  />
                  <FieldDescription id={`${APPROVER_INPUT_ID}-description`}>
                    {approverLocked
                      ? "Fixed after your first submission, so your worksheet goes back to the same Approving Officer."
                      : "Who reviews your worksheet. Fixed once you submit."}
                  </FieldDescription>
                  {detailError("approverPersonId") && (
                    <FieldError id={`${APPROVER_INPUT_ID}-error`}>
                      {detailError("approverPersonId")}
                    </FieldError>
                  )}
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>
        ) : (
          <FactList className="flex flex-col gap-4">
            <FactItem label="Project">{s.project ?? "—"}</FactItem>
            <FactItem label="Approving Officer">
              {s.approverName ?? "—"}
            </FactItem>
          </FactList>
        )}

        <RemarksPanel
          submissionId={s.id}
          viewerId={view.viewer.userId}
          remarks={view.remarks}
          canRemark={view.canRemark}
          placeholder="Add a note or reply to your approving officer…"
          helper={
            editable
              ? "Your remarks are shared with your Approving Officer when you submit."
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
              onClick={() => run(persist, { refresh: false })}
            >
              Save changes
            </Button>
            <Button disabled={submitting} onClick={submit}>
              {submitting ? <Spinner /> : <SendIcon />}
              {returned ? "Resubmit to AO" : "Submit to AO"}
            </Button>
          </div>
        )}
      </ActionBar>
    </div>
  );
}
