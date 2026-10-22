import { SearchIcon } from "lucide-react";
import type { Metadata } from "next";

import { PaginationBar } from "@/components/common/pagination-bar";
import { PageHeader } from "@/components/layout/page-header";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { listAuditQuery } from "@/data/audit";
import { requireUser } from "@/lib/auth/dal";

import { AuditTable } from "./_components/audit-table";
import { AuditTypeFilter } from "./_components/type-filter";

export const metadata: Metadata = { title: "Audit history" };

/** 7.4 — who did what and when. */
export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const type = typeof sp.type === "string" ? sp.type : undefined;
  const page = Number(typeof sp.page === "string" ? sp.page : 1) || 1;
  const { rows, total, types, pageSize } = await listAuditQuery({
    q,
    type,
    page,
  });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, type, page: undefined, ...p }))
      if (v !== undefined && v !== "") qs.set(k, String(v));
    const s = qs.toString();
    return s ? `/audit?${s}` : "/audit";
  };

  return (
    <>
      <PageHeader
        title="Audit history"
        description="Template edits, launches, submissions, decisions and account events."
      />
      <form action="/audit" className="max-w-md">
        {type && <input type="hidden" name="type" value={type} />}
        <InputGroup>
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            name="q"
            defaultValue={q}
            placeholder="Search summary or person"
            aria-label="Search audit history"
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton type="submit" variant="secondary">
              Search
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </form>
      <AuditTypeFilter types={types} />
      <AuditTable
        rows={rows.map((e) => ({
          id: e.id,
          createdAt: e.createdAt,
          actorUserId: e.actorUserId,
          actorLabel: e.actorLabel,
          summary: e.summary,
          action: e.action,
        }))}
      />
      <PaginationBar
        page={Math.min(page, pages)}
        pages={pages}
        total={total}
        pageSize={pageSize}
        noun="events"
        hrefFor={(p) => href({ page: p > 1 ? p : undefined })}
      />
    </>
  );
}
