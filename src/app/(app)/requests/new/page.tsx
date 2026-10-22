import type { Metadata } from "next";

import {
  LaunchForm,
  type LaunchStart,
  type TemplateDraft,
} from "@/app/(app)/requests/new/_components/launch-form";
import { TemplateStep } from "@/app/(app)/requests/new/_components/template-step";
import { PageHeader } from "@/components/layout/page-header";
import { getLaunchContextQuery } from "@/data/requests";
import { requirePmo } from "@/lib/auth/dal";
import { blankField, copyFields, copyName } from "@/lib/domain/fields";

export const metadata: Metadata = { title: "Launch collation request" };

const STARTS: Record<LaunchStart, { title: string; description: string }> = {
  existing: {
    title: "Launch with a template",
    description: "The request uses the template exactly as it is.",
  },
  copy: {
    title: "Launch with a copy of a template",
    description:
      "Edit the copy's columns for this request. The original template stays unchanged.",
  },
  blank: {
    title: "Launch with a new template",
    description:
      "Design the columns, or import them from an Excel file. The template is saved when the request launches.",
  },
};

const text = (v: string | string[] | undefined) =>
  typeof v === "string" ? v : undefined;

/** 2.1 — `?start=existing|copy|blank`; `template` is the one used or copied, `copyFrom` an earlier request. */
export default async function LaunchPage({
  searchParams,
}: PageProps<"/requests/new">) {
  await requirePmo();
  const sp = await searchParams;
  const start: LaunchStart =
    sp.start === "copy" || sp.start === "blank" ? sp.start : "existing";
  const ctx = await getLaunchContextQuery({
    templateId: start === "blank" ? undefined : text(sp.template),
    copyFrom: start === "blank" ? undefined : text(sp.copyFrom),
  });

  const source = ctx.template;
  const draft: TemplateDraft | null =
    start === "copy" && source
      ? {
          name: copyName(
            source.name,
            ctx.templates.map((t) => t.name),
          ),
          fields: copyFields(source.fields),
          basedOn: { id: source.id, name: source.name },
        }
      : start === "blank"
        ? {
            name: "",
            fields: [blankField(), blankField(), blankField()],
            basedOn: null,
          }
        : null;
  const options = ctx.templates.map((t) => ({
    id: t.id,
    name: t.name,
    fields: t.fields,
  }));
  // A copy needs its source first: pick it here, then the page continues with the copy.
  if (start === "copy" && !source)
    return (
      <>
        <PageHeader
          crumbs={[{ label: "Requests", href: "/requests" }]}
          title={STARTS.copy.title}
          description={STARTS.copy.description}
        />
        <TemplateStep mode="copy" templates={options} template={null} />
      </>
    );
  return (
    <LaunchForm
      key={`${start}:${source?.id ?? ""}`}
      start={start}
      heading={STARTS[start]}
      templates={options}
      template={
        start === "existing" && source
          ? { id: source.id, name: source.name, fields: source.fields }
          : null
      }
      draft={draft}
      groups={ctx.groups}
      copySources={ctx.copySources}
      copyPreview={ctx.copyPreview}
    />
  );
}
