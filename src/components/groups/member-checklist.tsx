"use client";

import { useState } from "react";

import { ItemList } from "@/components/common/item-list";
import { SearchInput } from "@/components/common/search-input";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@/components/ui/item";
import type { GroupMember } from "@/data/groups";

/**
 * A group's members as a checklist (shadcn Item + Checkbox): each is an officer on one project
 * with that project's approver. `unavailable` maps a member id to why it can't be ticked.
 */
export function MemberChecklist({
  members,
  selected,
  onSelectedChange,
  unavailable = new Map(),
}: {
  members: GroupMember[];
  selected: Set<string>;
  onSelectedChange: (selected: Set<string>) => void;
  unavailable?: Map<string, string>;
}) {
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();
  const visible = members.filter(
    (m) =>
      !term ||
      [m.name, m.project, m.department ?? "", m.approverName].some((s) =>
        s.toLowerCase().includes(term),
      ),
  );
  const available = members.filter((m) => !unavailable.has(m.id));
  const ticked = available.filter((m) => selected.has(m.id)).length;

  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(selected);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    onSelectedChange(next);
  };

  if (members.length === 0)
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyDescription>This group has no members.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );

  return (
    <div className="flex flex-col gap-3">
      <SearchInput
        value={q}
        onChange={setQ}
        placeholder="Search people, projects or approvers"
        className="max-w-none"
      />
      <ItemList>
        <Item size="sm" render={<label />} className="cursor-pointer">
          <ItemMedia>
            <Checkbox
              checked={available.length > 0 && ticked === available.length}
              indeterminate={ticked > 0 && ticked < available.length}
              disabled={available.length === 0}
              onCheckedChange={(c) =>
                toggle(
                  available.map((m) => m.id),
                  c === true,
                )
              }
              aria-label="Select all"
            />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>Select all</ItemTitle>
          </ItemContent>
          <ItemActions className="text-muted-foreground">
            {ticked} of {available.length} selected
          </ItemActions>
        </Item>
        {visible.map((m) => {
          const reason = unavailable.get(m.id);
          return (
            <div key={m.id}>
              <ItemSeparator />
              <Item
                size="sm"
                render={<label />}
                className={reason ? "opacity-60" : "cursor-pointer"}
              >
                <ItemMedia>
                  <Checkbox
                    checked={selected.has(m.id) && !reason}
                    disabled={Boolean(reason)}
                    onCheckedChange={(c) => toggle([m.id], c === true)}
                    aria-label={`Select ${m.name} on ${m.project}`}
                  />
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle>
                    {m.name}
                    {m.department && (
                      <span className="font-normal text-muted-foreground">
                        · {m.department}
                      </span>
                    )}
                  </ItemTitle>
                  <ItemDescription>
                    {m.project} · Approver: {m.approverName}
                  </ItemDescription>
                </ItemContent>
                {reason && (
                  <ItemActions className="text-muted-foreground">
                    {reason}
                  </ItemActions>
                )}
              </Item>
            </div>
          );
        })}
      </ItemList>
    </div>
  );
}
