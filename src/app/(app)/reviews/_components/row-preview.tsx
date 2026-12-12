"use client";

import { CheckIcon, ExternalLinkIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { decideSubmissionAction } from "@/actions/worksheets";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { WorksheetGrid } from "@/components/worksheet/worksheet-grid";
import type { QueueRow } from "@/data/worksheets";
import { useServerAction } from "@/hooks/use-server-action";

import { isAwaitingMe, nextLevelOf } from "./queue-rules";

/**
 * 4.2 — a submitted worksheet opened in the review list: its values, read-only, with Approve when
 * it awaits the viewer (4.4) and a link to its page, where it can be edited, returned or remarked on.
 */
export function RowPreview({ row }: { row: QueueRow }) {
  return (
    <div className="flex flex-col gap-3 py-1">
      {row.values && (
        <WorksheetGrid
          fields={row.fields}
          values={row.values}
          officer={{ name: row.officerName }}
        />
      )}
      {/* The main action on the right, as in dialogs and the action bar. */}
      <div className="flex flex-wrap justify-end gap-2">
        {isAwaitingMe(row) && <ApproveButton row={row} />}
        <Button
          variant="outline"
          render={<Link href={`/reviews/${row.id}`} />}
          nativeButton={false}
        >
          <ExternalLinkIcon />
          Open worksheet
        </Button>
      </div>
    </div>
  );
}

/**
 * 4.4 — approve at the viewer's level. The button says only "Approve"; the confirmation says where
 * it goes next (the next level, or the PMO).
 */
function ApproveButton({ row }: { row: QueueRow }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useServerAction();
  const next = nextLevelOf(row);

  const approve = () =>
    run(
      () =>
        decideSubmissionAction({
          submissionId: row.id,
          decision: "approve",
          remark: null,
        }),
      {
        success: (d) =>
          d.nextLevel
            ? `Approved and sent to ${d.nextLevel}`
            : "Approved. It goes to the PMO.",
        onSuccess: () => setOpen(false),
      },
    );

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <CheckIcon />
        Approve
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Approve ${row.officerName}'s worksheet?`}
        description={
          next
            ? `It goes to ${next} for the next approval.`
            : "This is the final approval: its values go into the PMO's Master Worksheet."
        }
        confirmLabel="Approve"
        pending={pending}
        onConfirm={approve}
      />
    </>
  );
}
