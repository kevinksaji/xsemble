import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/layout/page-header";
import { getTemplateQuery } from "@/data/templates";
import { requirePmo } from "@/lib/auth/dal";

import { DeleteTemplateButton } from "../_components/delete-template";
import { TemplateEditor } from "../_components/template-editor";

export const metadata: Metadata = { title: "Edit template" };

/** 1.5 — edits apply to future requests only. */
export default async function EditTemplatePage({
  params,
}: PageProps<"/templates/[id]">) {
  await requirePmo();
  const template = await getTemplateQuery((await params).id);
  if (!template) notFound();
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Templates", href: "/templates" }]}
        title={`Edit ${template.name}`}
        description={`Version ${template.version}. Requests already launched keep the version they were launched with.`}
        actions={
          <DeleteTemplateButton
            template={{
              id: template.id,
              name: template.name,
              usedBy: template.usedBy,
            }}
          />
        }
      />
      <TemplateEditor
        mode="edit"
        templateId={template.id}
        version={template.version}
        initialName={template.name}
        initialFields={template.fields}
      />
    </>
  );
}
