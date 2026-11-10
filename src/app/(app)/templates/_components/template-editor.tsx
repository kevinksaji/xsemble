"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { saveTemplateAction } from "@/actions/templates";
import {
  TemplateBuilder,
  useTemplateForm,
} from "@/components/templates/template-builder";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useServerAction } from "@/hooks/use-server-action";
import { type TemplateField } from "@/lib/domain/fields";
import { setServerErrors } from "@/lib/forms";

/** 1.2 / 1.4 / 1.5 / 1.6 — create, copy or edit a template: its columns only. */
export function TemplateEditor({
  mode,
  templateId,
  version,
  initialName,
  initialFields,
  basedOn,
}: {
  mode: "create" | "edit";
  templateId?: string;
  version?: number;
  initialName: string;
  initialFields: TemplateField[];
  basedOn: { id: string; name: string } | null;
}) {
  const router = useRouter();
  const form = useTemplateForm({ name: initialName, fields: initialFields });
  const { pending, run } = useServerAction();

  // Invalid columns are listed in the builder's error summary; focus goes to the first one.
  const save = form.handleSubmit(({ name, fields }) =>
    run(
      () =>
        saveTemplateAction({
          templateId,
          expectedVersion: version,
          name,
          fields,
          basedOnTemplateId: mode === "create" ? basedOn?.id : undefined,
        }),
      {
        success: mode === "edit" ? "Template updated" : "Template saved",
        inline: true,
        onError: (f) => setServerErrors(form.setError, f),
        onSuccess: () => router.push("/templates"),
        refresh: false,
      },
    ),
  );

  return (
    <div className="flex flex-col gap-4">
      <TemplateBuilder
        form={form}
        basedOn={basedOn}
        excelImport={mode === "create" ? "columns" : null}
      />

      <p className="text-xs text-muted-foreground">
        Columns and settings are saved when you click{" "}
        {mode === "edit" ? "Save changes" : "Save template"}. Edits only apply
        to requests launched afterwards.
      </p>

      <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
        <Button
          variant="ghost"
          render={<Link href="/templates" />}
          nativeButton={false}
        >
          Cancel
        </Button>
        <Button disabled={pending} onClick={save}>
          {pending && <Spinner />}
          {mode === "edit" ? "Save changes" : "Save template"}
        </Button>
      </div>
    </div>
  );
}
