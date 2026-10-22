"use client";

import { UserPlusIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { addOfficersAction } from "@/actions/requests";
import { DialogBody } from "@/components/common/dialog-body";
import { MemberChecklist } from "@/components/groups/member-checklist";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import type { GroupWithMembers } from "@/data/groups";
import { useServerAction } from "@/hooks/use-server-action";
import { projectKey } from "@/lib/domain/project";

/**
 * 2.1 — add more of the request's own group after launch, before the deadline; new
 * worksheets start as Draft. Projects already in the request can't be ticked.
 */
export function AddOfficersButton({
  requestId,
  requestRef,
  group,
  existingProjects,
  disabled,
}: {
  requestId: string;
  requestRef: string;
  /** The request's group; null once it has been deleted. */
  group: GroupWithMembers | null;
  existingProjects: string[];
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const { pending, run } = useServerAction();

  const unavailable = useMemo(() => {
    const present = new Set(existingProjects.map(projectKey));
    return new Map(
      (group?.members ?? [])
        .filter((m) => present.has(projectKey(m.project)))
        .map((m) => [m.id, "Already in this request"]),
    );
  }, [group, existingProjects]);
  const chosen = [...selected].filter((id) => !unavailable.has(id));

  const add = () =>
    run(
      () =>
        addOfficersAction({ requestId, ref: requestRef, memberIds: chosen }),
      {
        success: (d) => `Added ${d.added} worksheet(s)`,
        onSuccess: () => {
          setSelected(new Set());
          setOpen(false);
        },
      },
    );

  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={disabled}>
        <UserPlusIcon />
        Add officers
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Add officers</DialogTitle>
            <DialogDescription>
              {group
                ? `Members of ${group.name}. New worksheets start as Draft with the same deadline.`
                : "This request's group no longer exists."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {group ? (
              <MemberChecklist
                members={group.members}
                selected={selected}
                onSelectedChange={setSelected}
                unavailable={unavailable}
              />
            ) : (
              <Empty className="border border-dashed">
                <EmptyHeader>
                  <EmptyDescription>
                    Officers can only be added from the group the request was
                    launched to.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={pending || chosen.length === 0} onClick={add}>
              {pending && <Spinner />}
              Add {chosen.length || ""} officer{chosen.length === 1 ? "" : "s"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
