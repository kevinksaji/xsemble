"use client";

import { PencilIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { deleteGroupAction } from "@/actions/groups";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { RowActionsMenu } from "@/components/common/row-actions-menu";
import { GroupDialog } from "@/components/groups/group-dialog";
import type { GroupWithMembers } from "@/data/groups";
import { useServerAction } from "@/hooks/use-server-action";

/** 2.11 — a group's "⋯" menu: edit it, or delete it after a confirmation. */
export function GroupActions({ group }: { group: GroupWithMembers }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { pending, run } = useServerAction();

  return (
    <>
      <RowActionsMenu
        label={`Actions for ${group.name}`}
        actions={[
          {
            label: "Edit",
            icon: <PencilIcon />,
            onClick: () => setEditing(true),
          },
          {
            label: "Delete",
            icon: <Trash2Icon />,
            destructive: true,
            separated: true,
            onClick: () => setDeleting(true),
          },
        ]}
      />
      {/* Mounted only while editing, so each edit starts from the group's current members. */}
      {editing && (
        <GroupDialog
          group={group}
          open
          onOpenChange={setEditing}
          onSaved={() => router.refresh()}
        />
      )}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${group.name}?`}
        description="Requests already launched from this group keep their worksheets, but you can no longer add officers to them from it. This cannot be undone."
        confirmLabel="Delete group"
        destructive
        pending={pending}
        onConfirm={() =>
          run(() => deleteGroupAction(group.id), {
            success: `Group "${group.name}" deleted`,
            onSuccess: () => setDeleting(false),
          })
        }
      />
    </>
  );
}
