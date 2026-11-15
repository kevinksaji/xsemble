"use client";

import { UserPlusIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { addOfficersAction } from "@/actions/requests";
import { DialogBody } from "@/components/common/dialog-body";
import { ErrorSummary } from "@/components/common/error-summary";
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
import { schemaProblems } from "@/lib/forms";
import { addOfficersSchema } from "@/lib/schemas/requests";

/**
 * 2.1 — add more of the request's own group after launch, before the deadline; new
 * worksheets start as Draft. Officers already in the request can't be ticked.
 */
export function AddOfficersButton({
  requestId,
  requestRef,
  group,
  existingOfficerIds,
  disabled,
}: {
  requestId: string;
  requestRef: string;
  /** The request's group; null once it has been deleted. */
  group: GroupWithMembers | null;
  /** People who already have a worksheet in the request. */
  existingOfficerIds: string[];
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  /** Counts Add clicks; problems show from the first one (SGDS), and each refused one takes focus. */
  const [tries, setTries] = useState(0);
  const { pending, run } = useServerAction();

  const unavailable = useMemo(() => {
    const present = new Set(existingOfficerIds);
    return new Map(
      (group?.members ?? [])
        .filter((m) => present.has(m.personId))
        .map((m) => [m.id, "Already in this request"]),
    );
  }, [group, existingOfficerIds]);
  const chosen = [...selected].filter((id) => !unavailable.has(id));

  const input = { requestId, ref: requestRef, memberIds: chosen };
  const problems = tries > 0 ? schemaProblems(addOfficersSchema, input) : [];

  const add = () => {
    setTries((n) => n + 1);
    if (!addOfficersSchema.safeParse(input).success) return;
    run(() => addOfficersAction(input), {
      success: (d) => `Added ${d.added} worksheet(s)`,
      onSuccess: () => {
        setSelected(new Set());
        setTries(0);
        setOpen(false);
      },
    });
  };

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
            <ErrorSummary
              title="Fix this before adding officers"
              problems={problems}
              focusKey={tries}
            />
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
            {group && (
              <Button disabled={pending} onClick={add}>
                {pending && <Spinner />}
                Add {chosen.length || ""} officer
                {chosen.length === 1 ? "" : "s"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
