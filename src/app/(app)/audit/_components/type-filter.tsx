"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const TYPE_LABELS: Record<string, string> = {
  template: "Templates",
  group: "Groups",
  request: "Requests",
  submission: "Submissions",
  account: "Accounts",
};

/** shadcn ToggleGroup "Filter" pattern; the choice lives in the URL (`?type=`). */
export function AuditTypeFilter({ types }: { types: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const current = params.get("type") ?? "all";

  return (
    <ToggleGroup
      variant="outline"
      size="sm"
      value={[current]}
      onValueChange={(values) => {
        const next = values[0] ?? "all";
        const qs = new URLSearchParams(params);
        qs.delete("page");
        if (next === "all") qs.delete("type");
        else qs.set("type", next);
        const query = qs.toString();
        router.push(query ? `${pathname}?${query}` : pathname);
      }}
      aria-label="Filter by event type"
    >
      <ToggleGroupItem value="all">All</ToggleGroupItem>
      {types.map((t) => (
        <ToggleGroupItem key={t} value={t}>
          {TYPE_LABELS[t] ?? t}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
