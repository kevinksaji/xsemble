import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { getTemplateQuery, listTemplateNamesQuery } from "@/data/templates";
import { requirePmo } from "@/lib/auth/dal";
import { blankField, copyFields, copyName } from "@/lib/domain/fields";

import { TemplateEditor } from "../_components/template-editor";

export const metadata: Metadata = { title: "Spreadsheet editor" };

/** 1.2 blank · 1.4 from existing · 1.6 duplicate (`?from=<id>`). */
export default async function NewTemplatePage({
  searchParams,
}: PageProps<"/templates/new">) {
  await requirePmo();
  const { from } = await searchParams;
  const [source, names] = await Promise.all([
    typeof from === "string" ? getTemplateQuery(from) : null,
    listTemplateNamesQuery(),
  ]);
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Templates", href: "/templates" }]}
        title={source ? "Copy template" : "New template"}
        description={
          source
            ? "You are editing a separate copy. The original template stays unchanged."
            : "Define the columns officers will fill in, or import them from an Excel file."
        }
      />
      <TemplateEditor
        key={source?.id ?? "blank"}
        mode="create"
        initialName={source ? copyName(source.name, names) : ""}
        initialFields={
          source
            ? copyFields(source.fields)
            : [blankField(), blankField(), blankField()]
        }
        basedOn={source ? { id: source.id, name: source.name } : null}
      />
    </>
  );
}
