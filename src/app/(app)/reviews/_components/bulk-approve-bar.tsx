"use client";

import { CheckIcon } from "lucide-react";
import { useState } from "react";

import { approveSubmissionsAction } from "@/actions/worksheets";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { ItemList } from "@/components/common/item-list";
import { ActionBar } from "@/components/layout/action-bar";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { InboxRow } from "@/data/worksheets";
import { useServerAction } from "@/hooks/use-server-action";
import type { ErrorCode } from "@/lib/errors/catalog";

export type BulkApproveResult = {
  approved: { id: string; nextLevel: string | null }[];
  skipped: { id: string; code: ErrorCode }[];
};

/** "1 worksheet", "3 worksheets". */
export function worksheets(count: number) {
  return `${count} ${count === 1 ? "worksheet" : "worksheets"}`;
}

/** Where approving takes a worksheet: the next level's name, or null after the last. */
function nextLevelOf(row: InboxRow): string | null {
  return row.myLevel === null
    ? null
    : (row.approvalLevels[row.myLevel + 1]?.name ?? null);
}

/**
 * 4.4 — approve several at once: a sticky bar with the selection's count, and a confirmation
 * listing each selected worksheet under where it goes next (the next level, or the PMO).
 * Worksheets that changed in the meantime are skipped by the server and reported by the caller.
 */
export function BulkApproveBar({
  rows,
  onClear,
  onDone,
}: {
  /** The selected worksheets, all awaiting the viewer. */
  rows: InboxRow[];
  onClear: () => void;
  onDone: (result: BulkApproveResult) => void;
}) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useServerAction();
  if (rows.length === 0) return null;

  // Grouped by where each goes next, the PMO last.
  const destinations = new Map<string | null, InboxRow[]>();
  for (const row of rows) {
    const next = nextLevelOf(row);
    destinations.set(next, [...(destinations.get(next) ?? []), row]);
  }
  const groups = [...destinations].sort(([a], [b]) =>
    a === null ? 1 : b === null ? -1 : a.localeCompare(b),
  );

  const approve = () =>
    run(
      () => approveSubmissionsAction({ submissionIds: rows.map((r) => r.id) }),
      {
        success: (result) =>
          result.skipped.length === 0
            ? `Approved ${worksheets(result.approved.length)}.`
            : "",
        onSuccess: (result) => {
          setOpen(false);
          onDone(result);
        },
      },
    );

  return (
    <ActionBar>
      <div className="flex items-center gap-2">
        <span aria-live="polite" className="text-sm font-medium">
          {rows.length} selected
        </span>
        <Button variant="ghost" onClick={onClear}>
          Clear selection
        </Button>
      </div>
      <Button onClick={() => setOpen(true)}>
        <CheckIcon />
        Approve {rows.length}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Approve ${worksheets(rows.length)}?`}
        description="Each is approved at your level, as if you approved it on its own page."
        confirmLabel={`Approve ${rows.length}`}
        pending={pending}
        onConfirm={approve}
      >
        <ScrollArea className="max-h-80">
          <div className="flex flex-col gap-3">
            {groups.map(([next, group]) => (
              <section key={next ?? "pmo"} className="flex flex-col gap-1.5">
                <h3 className="text-sm font-medium">
                  {next ? `Goes to ${next}` : "Final approval, goes to the PMO"}
                </h3>
                <ItemList>
                  {group.map((row) => (
                    <Item key={row.id} size="sm">
                      <ItemContent>
                        <ItemTitle>{row.officerName}</ItemTitle>
                        <ItemDescription>
                          {row.project
                            ? `${row.requestName}, ${row.project}`
                            : row.requestName}
                        </ItemDescription>
                      </ItemContent>
                    </Item>
                  ))}
                </ItemList>
              </section>
            ))}
          </div>
        </ScrollArea>
      </ConfirmDialog>
    </ActionBar>
  );
}
