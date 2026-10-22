"use client";

import { CheckIcon, Undo2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { decideSubmissionAction } from "@/actions/worksheets";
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
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

/** 4.3 return (remark required) · 4.4 approve (remark optional). */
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
  const { pending, run } = useServerAction();

  const decide = () => {
    if (!mode) return;
    run(
      () =>
        decideSubmissionAction({
          submissionId,
          decision: mode,
          remark: remark.trim() || null,
        }),
      {
        success:
          mode === "approve"
            ? "Submission approved"
            : "Returned to the officer",
        onSuccess: () => router.push("/reviews"),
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
      <Dialog open={mode !== null} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {mode === "approve"
                ? "Approve this submission?"
                : "Return to the officer?"}
            </DialogTitle>
            <DialogDescription>
              {mode === "approve"
                ? "Its rows will appear in the PMO's Master Worksheet."
                : "The officer can correct the worksheet and resubmit it to you."}
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="decision-remark">
              Remark {mode === "return" ? "(required)" : "(optional)"}
            </FieldLabel>
            <Textarea
              id="decision-remark"
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder={
                mode === "return"
                  ? "Explain what needs to be corrected…"
                  : "Anything the officer should know"
              }
              autoFocus
            />
            <FieldDescription>
              The officer sees this in the remarks thread.
            </FieldDescription>
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMode(null)}>
              Cancel
            </Button>
            <Button
              disabled={pending || (mode === "return" && !remark.trim())}
              onClick={decide}
            >
              {pending && <Spinner />}
              {mode === "approve" ? "Approve" : "Return to officer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ActionBar>
  );
}
