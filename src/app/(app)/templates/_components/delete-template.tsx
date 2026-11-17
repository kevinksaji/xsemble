"use client";

import { Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { deleteTemplateAction } from "@/actions/templates";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useServerAction } from "@/hooks/use-server-action";

export type DeletableTemplate = {
  id: string;
  name: string;
  /** Requests launched with it; they keep their own copy of its columns. */
  usedBy: number;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** 1.7 — confirm before deleting a template; says what happens to requests launched with it. */
export function DeleteTemplateDialog({
  template,
  open,
  onOpenChange,
  onDeleted,
}: {
  template: DeletableTemplate;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** After the delete succeeds; the list refreshes itself when this is omitted. */
  onDeleted?: () => void;
}) {
  const { pending, run } = useServerAction();
  const requests =
    template.usedBy > 0
      ? ` The ${plural(template.usedBy, "request")} launched with it do not change: they keep their worksheets and their own copy of its columns.`
      : "";
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Delete ${template.name}?`}
      description={`This permanently removes the template from the library.${requests} This cannot be undone.`}
      confirmLabel="Delete template"
      destructive
      pending={pending}
      onConfirm={() =>
        run(() => deleteTemplateAction(template.id), {
          success: `Template "${template.name}" deleted`,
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

/** The template page's own "Delete" button; goes back to Templates once it is gone. */
export function DeleteTemplateButton({
  template,
}: {
  template: DeletableTemplate;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Trash2Icon />
        Delete
      </Button>
      <DeleteTemplateDialog
        template={template}
        open={open}
        onOpenChange={setOpen}
        onDeleted={() => router.push("/templates")}
      />
    </>
  );
}
