"use client";

import { type ReactNode, useCallback } from "react";

import { saveValuesAction } from "@/actions/worksheets";
import {
  SaveStatus,
  WorksheetCard,
} from "@/components/worksheet/worksheet-card";
import type { WorksheetPage } from "@/data/worksheets";
import { useWorksheetAutosave } from "@/hooks/use-worksheet-autosave";
import type { WorksheetValues } from "@/lib/domain/worksheet";

import { ReviewActions } from "./review-actions";

/**
 * 4.2 — the worksheet under review. While it is this approver's turn they may correct its values
 * (autosaved and audited); otherwise it is read-only. `aside` holds the progress and remarks.
 */
export function ReviewWorksheet({
  view,
  aside,
}: {
  view: WorksheetPage;
  aside: ReactNode;
}) {
  const s = view.submission;
  const { access, review } = view;
  const levels = s.approvalLevels;
  const level = review.currentLevel ?? 0;

  const save = useCallback(
    (draft: { values: WorksheetValues }, _saved: unknown, revision: number) =>
      saveValuesAction({ submissionId: s.id, values: draft.values, revision }),
    [s.id],
  );
  const { draft, change, saveState, flush } = useWorksheetAutosave({
    initial: { values: s.values },
    revision: s.revision,
    save,
  });

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <WorksheetCard
        fields={s.fields}
        values={draft.values}
        officerName={s.officerName}
        onChange={
          access.canEditValues ? (values) => change({ values }) : undefined
        }
        description={
          access.canEditValues ? (
            <>
              <SaveStatus state={saveState} /> · You can correct values while it
              is with you.
            </>
          ) : (
            "Read only. It is not with you at the moment."
          )
        }
      />
      <div className="flex flex-col gap-4">{aside}</div>
      <ReviewActions
        className="xl:col-span-2"
        submissionId={s.id}
        canDecide={access.canDecide}
        level={levels[level]?.name ?? "approver"}
        nextLevel={levels[level + 1]?.name ?? null}
        beforeDecide={flush}
      />
    </div>
  );
}
