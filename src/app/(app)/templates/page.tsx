import { PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { listTemplatesQuery } from "@/data/templates";
import { requirePmo } from "@/lib/auth/dal";

import { TemplatesTable } from "./_components/templates-table";

export const metadata: Metadata = { title: "Templates" };

export default async function TemplatesPage() {
  await requirePmo();
  const templates = await listTemplatesQuery();
  return (
    <>
      <PageHeader
        title="Templates"
        description="Pick a template and launch a new collation request, or edit / duplicate an existing one."
        actions={
          <Button render={<Link href="/templates/new" />} nativeButton={false}>
            <PlusIcon />
            New template
          </Button>
        }
      />
      <TemplatesTable
        templates={templates.map((t) => ({
          id: t.id,
          name: t.name,
          fields: t.fields,
          version: t.version,
          usedBy: t.usedBy,
          basedOnTemplateName: t.basedOnTemplateName,
        }))}
      />
    </>
  );
}
