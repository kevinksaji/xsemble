"use client";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { KeyValueItem, KeyValueList } from "@/components/common/key-value-item";
import type { ApprovalLevel } from "@/lib/domain/approval-levels";
import { formatDate } from "@/lib/domain/deadline";

/** 2.2 — the "Launch collation request?" confirmation before launching. */
export function ConfirmLaunchDialog({
  open,
  onBack,
  onConfirm,
  pending,
  name,
  recipients,
  deadline,
  approvalLevels,
}: {
  open: boolean;
  onBack: () => void;
  onConfirm: () => void;
  pending: boolean;
  name: string;
  recipients: number;
  deadline: string;
  approvalLevels: ApprovalLevel[];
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
      onConfirm={onConfirm}
    >
      <KeyValueList>
        <KeyValueItem label="Request">{name}</KeyValueItem>
        <KeyValueItem label="Recipients">{recipients} selected</KeyValueItem>
        <KeyValueItem label="Deadline">
          {formatDate(deadline)}, 11:59pm SGT
        </KeyValueItem>
        <KeyValueItem label="Approval levels">
          {approvalLevels.map((l) => l.name.trim()).join(" → ")}
        </KeyValueItem>
      </KeyValueList>
    </ConfirmDialog>
  );
}
