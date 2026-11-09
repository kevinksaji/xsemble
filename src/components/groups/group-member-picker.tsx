"use client";

import { PlusIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { GroupWithMembers } from "@/data/groups";

import { GroupDialog } from "./group-dialog";
import { MemberChecklist } from "./member-checklist";

/**
 * 2.1 / 2.3 — a request goes to one group (2.1): choose it, then tick the members of it
 * who receive the request. "New group" creates one and chooses it.
 */
export function GroupMemberPicker({
  groups,
  groupId,
  onGroupChange,
  selected,
  onSelectedChange,
  onGroupCreated,
}: {
  groups: GroupWithMembers[];
  groupId: string;
  onGroupChange: (groupId: string) => void;
  selected: Set<string>;
  onSelectedChange: (selected: Set<string>) => void;
  onGroupCreated: (group: GroupWithMembers) => void;
}) {
  const [creating, setCreating] = useState(false);
  const group = groups.find((g) => g.id === groupId) ?? null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recipients</CardTitle>
        <CardDescription>
          Choose a group, then the people in it who receive this request.
        </CardDescription>
        <CardAction>
          <Button variant="link" onClick={() => setCreating(true)}>
            <PlusIcon />
            New group
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Field>
          <FieldLabel>Group</FieldLabel>
          <Select
            value={groupId || null}
            onValueChange={(v) => v && onGroupChange(v)}
            items={groups.map((g) => ({ value: g.id, label: g.name }))}
          >
            <SelectTrigger className="w-full max-w-md">
              <SelectValue
                placeholder={
                  groups.length === 0 ? "No groups yet" : "Choose a group…"
                }
              />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {groups.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name} · {g.members.length} member
                  {g.members.length === 1 ? "" : "s"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {group && (
          <MemberChecklist
            members={group.members}
            selected={selected}
            onSelectedChange={onSelectedChange}
          />
        )}
      </CardContent>
      <GroupDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={onGroupCreated}
      />
    </Card>
  );
}
