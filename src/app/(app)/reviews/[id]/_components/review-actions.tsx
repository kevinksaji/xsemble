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

/**
 * 4.3 return: a dialog that asks for the reason (required), posted to the remarks thread.
 * 4.4 approve: a plain confirmation; anything else to say goes in the remarks panel.
 */
export function ReviewActions({
  submissionId,
  canDecide,
}: {
  submissionId: string;
  canDecide: boolean;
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
      () =>
        decideSubmissionAction({
          submissionId,
          decision: mode,
          remark: mode === "return" ? remark.trim() : null,
        }),
      {
        success:
          mode === "approve"
            ? "Submission approved"
            : "Returned to the officer",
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
    <ActionBar>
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
            Approve submission
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={mode === "approve"}
        onOpenChange={(o) => !o && setMode(null)}
        title="Approve this submission?"
        description="Its values go into the PMO's Master Worksheet."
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
              The officer can correct the worksheet and resubmit it to you.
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
              Posted to the remarks thread, where the officer sees it.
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
