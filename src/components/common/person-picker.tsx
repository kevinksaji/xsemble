"use client";

import { UserPlusIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";

export type PickedPerson = {
  id: string;
  name: string;
  email: string | null;
  department: string | null;
};

const TYPING_REASONS = ["input-change", "input-clear", "input-paste"];

/**
 * Searches people server-side with `search` (shadcn Combobox, filtering off): the whole directory
 * for a PMO building a group, or the possible approvers for an officer (3.4).
 * Without `value` it is an "add someone" search that clears after each pick; with `value`
 * it shows the parent's current choice whenever the popup is closed.
 */
export function PersonPicker({
  search,
  value,
  onPick,
  placeholder = "Search people by name…",
  onCreateNew,
  excludeIds = [],
  disabled = false,
  id,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: {
  /** A Server Action that finds people matching the typed text. */
  search: (query: string) => Promise<PickedPerson[]>;
  value?: { name: string } | null;
  onPick: (p: PickedPerson) => void;
  placeholder?: string;
  /** Offer "Add <query> as a new person" when nobody matches. */
  onCreateNew?: (name: string) => void;
  excludeIds?: string[];
  disabled?: boolean;
  /** For a `FieldLabel htmlFor`, and for focusing the input from an error summary. */
  id?: string;
  /** The input's name when no `FieldLabel` points at it. */
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<PickedPerson[]>([]);
  const [searchFailed, setSearchFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const found = await search(query);
        if (!live) return;
        setResults(found);
        setSearchFailed(false);
      } catch {
        // Offline or the server failed: say so in the list rather than "No one found".
        if (!live) return;
        setResults([]);
        setSearchFailed(true);
      }
    }, 150);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [query, open, search]);

  const items = results.filter((p) => !excludeIds.includes(p.id));
  // Everyone who matched is excluded (e.g. already in the group): say so, rather than offering
  // to create them again as a new person.
  const allExcluded = results.length > 0 && items.length === 0;
  const typed = query.trim();
  const shown = value === undefined || open ? query : (value?.name ?? "");

  return (
    <Combobox<PickedPerson>
      items={items}
      filter={null}
      value={null}
      disabled={disabled}
      open={open}
      onOpenChange={(o) => {
        if (o && value !== undefined) setQuery(value?.name ?? "");
        setOpen(o);
      }}
      inputValue={shown}
      onInputValueChange={(next, details) => {
        // Only typing changes the text; the Combobox would otherwise rewrite it on pick and
        // close from its own (always empty) selection.
        if (TYPING_REASONS.includes(details.reason)) setQuery(next);
      }}
      itemToStringLabel={(p) => p.name}
      onValueChange={(p) => {
        if (!p) return;
        onPick(p);
        setQuery("");
      }}
    >
      <ComboboxInput
        id={id}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid || undefined}
        aria-describedby={ariaDescribedBy}
        placeholder={placeholder}
        className="w-full"
      />
      <ComboboxContent>
        <ComboboxEmpty>
          {searchFailed ? (
            "Search is not available right now. Try again."
          ) : allExcluded ? (
            "Already added."
          ) : onCreateNew && typed ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onCreateNew(typed);
                setQuery("");
                setOpen(false);
              }}
            >
              <UserPlusIcon />
              Add &quot;{typed}&quot; as a new person
            </Button>
          ) : (
            "No one found."
          )}
        </ComboboxEmpty>
        <ComboboxList>
          {(p: PickedPerson) => (
            <ComboboxItem key={p.id} value={p}>
              <Item size="xs" className="p-0">
                <ItemContent>
                  <ItemTitle>{p.name}</ItemTitle>
                  <ItemDescription>
                    {[p.department, p.email].filter(Boolean).join(" · ") ||
                      "No details"}
                  </ItemDescription>
                </ItemContent>
              </Item>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
