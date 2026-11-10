"use client";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { KeyValueItem } from "@/components/common/key-value-item";
import { ItemGroup } from "@/components/ui/item";
import { formatDate } from "@/lib/domain/deadline";

/** 2.2 — the "Launch collation request?" confirmation before launching. */
export function ConfirmLaunchDialog({
  open,
  onBack,
  onConfirm,
  pending,
  disabled,
  name,
  recipients,
  deadline,
}: {
  open: boolean;
  onBack: () => void;
  onConfirm: () => void;
  pending: boolean;
  disabled: boolean;
  name: string;
  recipients: number;
  deadline: string;
}) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(o) => !o && onBack()}
      title="Launch collation request?"
      description="Review the details before launching. This will create submissions for the selected recipients."
      cancelLabel="Back"
      confirmLabel="Confirm & launch"
      pending={pending}
      disabled={disabled}
      onConfirm={onConfirm}
    >
      <ItemGroup>
        <KeyValueItem label="Request">{name}</KeyValueItem>
        <KeyValueItem label="Recipients">{recipients} selected</KeyValueItem>
        <KeyValueItem label="Deadline">
          {formatDate(deadline)}, 11:59pm SGT
        </KeyValueItem>
      </ItemGroup>
    </ConfirmDialog>
  );
}
