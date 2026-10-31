"use client";

import { Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { deleteRequestAction } from "@/actions/requests";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useServerAction } from "@/hooks/use-server-action";

export type DeletableRequest = {
  ref: string;
  name: string;
  /** Worksheets launched, and how many of them are approved (lost with the request). */
  worksheets: number;
  approved: number;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** 2.12 — confirm before deleting a request; says what is lost with it. */
export function DeleteRequestDialog({
  request,
  open,
  onOpenChange,
  onDeleted,
}: {
  request: DeletableRequest;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** After the delete succeeds; the list refreshes itself when this is omitted. */
  onDeleted?: () => void;
}) {
  const { pending, run } = useServerAction();
  const approved =
    request.approved > 0
      ? `, including ${plural(request.approved, "approved worksheet")} and their data in the Master Worksheet`
      : "";
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Delete ${request.name}?`}
      description={`This permanently deletes the request and its ${plural(request.worksheets, "worksheet")}${approved}, with their remarks and uploaded files. Officers and approving officers lose access to it. This can't be undone.`}
      confirmLabel="Delete request"
      destructive
      pending={pending}
      onConfirm={() =>
        run(() => deleteRequestAction(request.ref), {
          success: `Request "${request.name}" deleted`,
          onSuccess: () => {
            onOpenChange(false);
            onDeleted?.();
          },
          refresh: !onDeleted,
        })
      }
    />
  );
}

/** The request page's own "Delete" button; goes back to Requests once it's gone. */
export function DeleteRequestButton({
  request,
}: {
  request: DeletableRequest;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Trash2Icon />
        Delete
      </Button>
      <DeleteRequestDialog
        request={request}
        open={open}
        onOpenChange={setOpen}
        onDeleted={() => router.push("/requests")}
      />
    </>
  );
}
