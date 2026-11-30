"use client";

import { CheckIcon, Undo2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { decideSubmissionAction } from "@/actions/worksheets";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { ActionBar } from "@/components/layout/action-bar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { errorMessage } from "@/lib/errors/catalog";
import type { ActionResult } from "@/lib/errors/result";

/**
 * 4.3 return: a dialog that asks for the reason (required), posted to the remarks thread; the
 * officer's resubmission comes straight back to this level.
 * 4.4 approve: a plain confirmation saying where it goes next (the next level, or the PMO).
 * Pending edits are saved first (`beforeDecide`), so the decision is about what was saved.
 */
export function ReviewActions({
  submissionId,
  canDecide,
  level,
  nextLevel,
  beforeDecide,
  className,
}: {
  submissionId: string;
  canDecide: boolean;
  /** The deciding level, e.g. "DD". */
  level: string;
  /** The level after this one; null when this is the last. */
  nextLevel: string | null;
  beforeDecide: () => Promise<ActionResult<unknown>>;
  className?: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"return" | "approve" | null>(null);
  const [remark, setRemark] = useState("");
  /** 4.3 — the remark's error, shown when Return is clicked without one (SGDS: on submit). */
  const [remarkError, setRemarkError] = useState<string | null>(null);
  const { pending, run } = useServerAction();

  const decide = () => {
    if (!mode) return;
    if (mode === "return" && !remark.trim()) {
      setRemarkError(errorMessage("return_needs_remark"));
      document.getElementById("decision-remark")?.focus();
      return;
    }
    run(
      async () => {
        const saved = await beforeDecide();
        if (!saved.ok) return saved;
        return decideSubmissionAction({
          submissionId,
          decision: mode,
          remark: mode === "return" ? remark.trim() : null,
        });
      },
      {
        success: (d) =>
          mode === "return"
            ? "Returned to the officer"
            : d.nextLevel
              ? `Approved and sent to ${d.nextLevel}`
              : "Approved. It goes to the PMO.",
        onSuccess: () => router.push("/reviews"),
        inline: true,
        onError: (f) => {
          const message = f.fieldErrors?.remark?.join(" ");
          if (message) {
            setRemarkError(message);
            document.getElementById("decision-remark")?.focus();
          }
        },
      },
    );
  };

  return (
    <ActionBar className={className}>
      <Button
        variant="ghost"
        render={<Link href="/reviews" />}
        nativeButton={false}
      >
        Back
      </Button>
      {canDecide && (
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setMode("return")}>
            <Undo2Icon />
            Return to officer
          </Button>
          <Button onClick={() => setMode("approve")}>
            <CheckIcon />
            {nextLevel ? `Approve and send to ${nextLevel}` : "Approve (final)"}
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={mode === "approve"}
        onOpenChange={(o) => !o && setMode(null)}
        title={`Approve as ${level}?`}
        description={
          nextLevel
            ? `It goes to ${nextLevel} for the next approval.`
            : "This is the final approval: its values go into the PMO's Master Worksheet."
        }
        confirmLabel="Approve"
        pending={pending}
        onConfirm={decide}
      />
      <Dialog
        open={mode === "return"}
        onOpenChange={(o) => !o && setMode(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Return to the officer?</DialogTitle>
            <DialogDescription>
              The officer can correct the worksheet. When they resubmit, it
              comes straight back to you.
            </DialogDescription>
          </DialogHeader>
          <Field data-invalid={Boolean(remarkError)}>
            <FieldLabel htmlFor="decision-remark">
              What needs to change
            </FieldLabel>
            <Textarea
              id="decision-remark"
              value={remark}
              onChange={(e) => {
                setRemark(e.target.value);
                if (e.target.value.trim()) setRemarkError(null);
              }}
              aria-invalid={Boolean(remarkError)}
              aria-describedby={
                remarkError ? "decision-remark-error" : undefined
              }
              placeholder="Explain what needs to be corrected…"
              autoFocus
            />
            <FieldError id="decision-remark-error">{remarkError}</FieldError>
            <FieldDescription>
              Posted to the remarks thread, where the officer and the other
              approvers see it.
            </FieldDescription>
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMode(null)}>
              Cancel
            </Button>
            <Button disabled={pending} onClick={decide}>
              {pending && <Spinner />}
              Return to officer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ActionBar>
  );
}
