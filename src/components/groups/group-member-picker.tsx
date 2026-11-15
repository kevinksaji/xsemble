"use client";

import { PencilIcon, PlusIcon } from "lucide-react";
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
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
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
 * 2.1 / 2.3 / 2.11 — a request goes to one group (2.1): choose it, then tick the members of it
 * who receive the request. "New group" creates one and chooses it; "Edit group" changes the
 * chosen group itself (saved for every later request), so it can be made to match a pre-fill
 * without leaving the page.
 */
export function GroupMemberPicker({
  groups,
  groupId,
  onGroupChange,
  selected,
  onSelectedChange,
  onGroupCreated,
  onGroupUpdated,
  groupError,
  membersError,
}: {
  groups: GroupWithMembers[];
  groupId: string;
  onGroupChange: (groupId: string) => void;
  selected: Set<string>;
  onSelectedChange: (selected: Set<string>) => void;
  onGroupCreated: (group: GroupWithMembers) => void;
  onGroupUpdated: (group: GroupWithMembers) => void;
  /** Shown once the page is submitted ("Choose a group", "Select at least one recipient"). */
  groupError?: string;
  membersError?: string;
}) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const group = groups.find((g) => g.id === groupId) ?? null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recipients</CardTitle>
        <CardDescription>
          Choose a group, then the people in it who receive this request.
        </CardDescription>
        <CardAction className="flex flex-wrap gap-1">
          <Button
            variant="link"
            disabled={!group}
            onClick={() => setEditing(true)}
          >
            <PencilIcon />
            Edit group
          </Button>
          <Button variant="link" onClick={() => setCreating(true)}>
            <PlusIcon />
            New group
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Field data-invalid={Boolean(groupError)}>
          <FieldLabel htmlFor="recipient-group">Group</FieldLabel>
          <Select
            value={groupId || null}
            onValueChange={(v) => v && onGroupChange(v)}
            items={groups.map((g) => ({ value: g.id, label: g.name }))}
          >
            <SelectTrigger
              id="recipient-group"
              className="w-full max-w-md"
              aria-invalid={Boolean(groupError)}
              aria-describedby={
                groupError ? "recipient-group-error" : undefined
              }
            >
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
        {groupError && (
          <FieldError id="recipient-group-error" className="-mt-2">
            {groupError}
          </FieldError>
        )}
        {membersError && group && <FieldError>{membersError}</FieldError>}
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
      {/* Mounted only while editing, so each edit starts from the group's current members. */}
      {editing && group && (
        <GroupDialog
          group={group}
          open
          onOpenChange={setEditing}
          onSaved={onGroupUpdated}
        />
      )}
    </Card>
  );
}
