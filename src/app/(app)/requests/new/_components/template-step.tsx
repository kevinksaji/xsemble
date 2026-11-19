"use client";

import { useRouter } from "next/navigation";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { WorksheetGrid } from "@/components/worksheet/worksheet-grid";
import type { TemplateField } from "@/lib/domain/fields";

/** A saved template as the launch page offers it. */
export type TemplateOption = {
  id: string;
  name: string;
  fields: TemplateField[];
};

const COPY = {
  existing: {
    title: "Template",
    description:
      "Officers fill in this template's columns. It is used as it is.",
    label: "Template",
  },
  copy: {
    title: "Template to copy",
    description:
      "Edit a copy's columns for this request. The original stays unchanged.",
    label: "Copy from",
  },
};

/**
 * 2.1 — choose the saved template to use as it is, or to copy. The choice lives in the URL,
 * because the server prepares the earlier requests that can pre-fill it.
 */
export function TemplatePicker({
  mode,
  templates,
  template,
  error,
}: {
  mode: "existing" | "copy";
  templates: TemplateOption[];
  template: TemplateOption | null;
  /** Shown once the page is submitted without a template. */
  error?: string;
}) {
  const router = useRouter();
  const text = COPY[mode];
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor="template-select">{text.label}</FieldLabel>
      <Select
        value={template?.id ?? null}
        onValueChange={(id) =>
          id && router.replace(`/requests/new?start=${mode}&template=${id}`)
        }
        items={templates.map((t) => ({ value: t.id, label: t.name }))}
      >
        <SelectTrigger
          id="template-select"
          className="w-full max-w-md"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "template-select-error" : undefined}
        >
          <SelectValue placeholder="Choose a template…" />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {templates.map((t) => (
            <SelectItem key={t.id} value={t.id}>
              {t.name} · {t.fields.length} fields
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldDescription>{text.description}</FieldDescription>
      <FieldError id="template-select-error">{error}</FieldError>
    </Field>
  );
}

/** 2.1 — the copy flow's first page: choose the template to copy, then the launch page opens. */
export function TemplateStep({ templates }: { templates: TemplateOption[] }) {
  const text = COPY.copy;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
      </CardHeader>
      <CardContent>
        <TemplatePicker mode="copy" templates={templates} template={null} />
      </CardContent>
    </Card>
  );
}

/** 2.2 — a saved template's worksheet as officers will see it, read-only. */
export function TemplatePreviewCard({ fields }: { fields: TemplateField[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>What officers will see</CardTitle>
        <CardDescription>
          Read-only preview — no data can be entered or submitted.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <WorksheetGrid
          fields={fields}
          values={{}}
          officer={{ placeholder: "Officer's name" }}
        />
      </CardContent>
    </Card>
  );
}
