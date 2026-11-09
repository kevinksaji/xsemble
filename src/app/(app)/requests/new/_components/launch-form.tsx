"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { launchRequestAction } from "@/actions/requests";
import { PageHeader } from "@/components/layout/page-header";
import { useTemplateForm } from "@/components/templates/template-builder";
import type { GroupWithMembers } from "@/data/groups";
import type { CopyPreview, CopySource } from "@/data/requests";
import { useServerAction } from "@/hooks/use-server-action";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes-warning";
import { dateFromDaysFromToday } from "@/lib/domain/deadline";
import type { TemplateField } from "@/lib/domain/fields";
import { onOfficers } from "@/lib/domain/officer";
import { worksheetRows } from "@/lib/domain/worksheet-rows";
import { schemaProblems } from "@/lib/forms";
import {
  launchDetailsSchema,
  type LaunchFormOutput,
  launchFormSchema,
  type LaunchFormValues,
} from "@/lib/schemas/requests";
import { templateFormSchema } from "@/lib/schemas/templates";

import { ConfirmLaunchDialog } from "./confirm-launch-dialog";
import { PrefillUpload } from "./prefill-upload";
import { RecipientsPrefillStep } from "./recipients-prefill-step";
import { TemplateDetailsStep } from "./template-details-step";
import type { TemplateOption } from "./template-step";
import { useLaunchPrefill } from "./use-launch-prefill";

/** 2.1 — the three ways to start: a saved template as it is, an edited copy of one, or a new template. */
export type LaunchStart = "existing" | "copy" | "blank";

type LaunchStep = "template" | "prefill";

export type TemplateDraft = {
  name: string;
  fields: TemplateField[];
  /** The template a copy was made from. */
  basedOn: { id: string; name: string } | null;
};

/**
 * 2.1 / 2.2 / 2.3 / 2.7 / 2.10 — launching a request in two steps: the template and details, then
 * the recipients and pre-fill. A new template is saved only when the request launches, so both
 * steps stay mounted and nothing entered is lost moving between them. A request goes to one group
 * (2.1), and pre-filling from either source needs the selected recipients to be exactly the
 * source's officers (its PMC column), or Launch stays disabled.
 */
export function LaunchForm({
  start,
  heading,
  templates,
  template,
  draft,
  groups: initialGroups,
  copySources,
  copyPreview,
}: {
  start: LaunchStart;
  /** The first step's title and description: what this way of starting is. */
  heading: { title: string; description: string };
  templates: TemplateOption[];
  /** `existing`: the template chosen so far. */
  template: TemplateOption | null;
  /** `copy` / `blank`: where the new template starts. */
  draft: TemplateDraft | null;
  groups: GroupWithMembers[];
  copySources: CopySource[];
  copyPreview: CopyPreview;
}) {
  const router = useRouter();
  const designing = start !== "existing";
  const form = useForm<LaunchFormValues, unknown, LaunchFormOutput>({
    resolver: zodResolver(launchFormSchema),
    defaultValues: {
      name: template?.name ?? draft?.name ?? "",
      description: "",
      deadlineDate: dateFromDaysFromToday(14),
      groupId: "",
      memberIds: [],
    },
  });
  const templateForm = useTemplateForm(draft ?? { name: "", fields: [] });
  const [name, description, deadline, groupId, memberIds] = useWatch({
    control: form.control,
    name: ["name", "description", "deadlineDate", "groupId", "memberIds"],
  });
  const [draftName, draftFields] = useWatch({
    control: templateForm.control,
    name: ["name", "fields"],
  });
  const fields: TemplateField[] = designing
    ? draftFields
    : (template?.fields ?? []);

  // Subscribes to dirty state: the exercise name follows the template's until the PMO edits it.
  const nameEdited = Boolean(form.formState.dirtyFields.name);
  useEffect(() => {
    if (designing && !nameEdited) form.setValue("name", draftName);
  }, [designing, nameEdited, draftName, form]);

  const [step, setStep] = useState<LaunchStep>("template");
  const [groups, setGroups] = useState(initialGroups);
  const [confirming, setConfirming] = useState(false);
  const { pending, run } = useServerAction();

  const group = groups.find((g) => g.id === groupId) ?? null;
  const members = useMemo(
    () => group?.members.filter((m) => memberIds.includes(m.id)) ?? [],
    [group, memberIds],
  );
  /** Chooses a group and ticks the members who are `officers` (none, when there is no source). */
  const selectGroup = (target: GroupWithMembers, officers: string[] | null) => {
    form.setValue("groupId", target.id, { shouldValidate: true });
    form.setValue(
      "memberIds",
      officers ? onOfficers(target.members, officers).map((m) => m.id) : [],
      { shouldValidate: true },
    );
  };
  const prefill = useLaunchPrefill({
    fields,
    copySources,
    copyPreview,
    groups,
    group,
    members,
    onSelect: selectGroup,
  });

  const templateProblems = designing
    ? schemaProblems(templateFormSchema, {
        name: draftName,
        fields: draftFields,
      })
    : template
      ? []
      : ["Choose a template"];
  const stepOneProblems = [
    ...templateProblems,
    ...schemaProblems(launchDetailsSchema, {
      name,
      description,
      deadlineDate: deadline,
    }),
  ];
  const problems = [
    ...stepOneProblems,
    ...schemaProblems(launchFormSchema, {
      name,
      description,
      deadlineDate: deadline,
      groupId,
      memberIds,
    }).filter((p) => !stepOneProblems.includes(p)),
    ...prefill.problems,
  ];

  useUnsavedChangesWarning(
    form.formState.isDirty || templateForm.formState.isDirty || !!prefill.rows,
  );

  const launch = form.handleSubmit((values) => {
    const newTemplate = templateFormSchema.safeParse(templateForm.getValues());
    const chosen = designing
      ? newTemplate.success
        ? {
            kind: "new" as const,
            ...newTemplate.data,
            basedOnTemplateId: draft?.basedOn?.id ?? null,
          }
        : null
      : template
        ? { kind: "existing" as const, templateId: template.id }
        : null;
    // Launch is disabled until the template is chosen or valid (`problems`); this is a backstop.
    if (!chosen) return;
    run(
      () =>
        launchRequestAction({
          name: values.name,
          description: values.description,
          deadlineDate: values.deadlineDate,
          groupId: values.groupId,
          memberIds: members.map((m) => m.id),
          template: chosen,
          prefill: prefill.prefill,
        }),
      {
        success: "Request launched",
        onSuccess: (d) => router.push(`/requests/${d.ref}`),
        onError: () => setConfirming(false),
        refresh: false,
      },
    );
  });

  return (
    <div className="flex flex-col gap-6">
      {/* The page is its current step; the earlier one is a crumb that goes back. */}
      {step === "template" ? (
        <PageHeader
          crumbs={[{ label: "Requests", href: "/requests" }]}
          title={heading.title}
          description={heading.description}
        />
      ) : (
        <PageHeader
          crumbs={[
            { label: "Requests", href: "/requests" },
            { label: heading.title, onClick: () => setStep("template") },
          ]}
          title="Recipients and pre-fill"
          description="Choose who receives the request and what their worksheets start with."
        />
      )}

      {/* Both steps stay mounted so nothing entered is lost moving between them. */}
      <div hidden={step !== "template"}>
        <TemplateDetailsStep
          start={start}
          templates={templates}
          template={template}
          draft={draft}
          templateForm={templateForm}
          detailsForm={form}
          onImported={(r) =>
            prefill.setExcel(
              r.rows.length > 0 ? { fileName: r.fileName, rows: r.rows } : null,
            )
          }
          prefillUpload={
            // 2.7 — a new template reads its rows with "Import Excel" above; a saved or copied one
            // takes a file of data here, once its columns are settled.
            start !== "blank" && templateProblems.length === 0 ? (
              <PrefillUpload fields={fields} onLoaded={prefill.setExcel} />
            ) : null
          }
          prefillFileName={prefill.excel?.fileName ?? null}
          problems={stepOneProblems}
          onNext={() => setStep("prefill")}
        />
      </div>
      <div hidden={step !== "prefill"}>
        <RecipientsPrefillStep
          fields={fields}
          groups={groups}
          groupId={groupId}
          memberIds={memberIds}
          onGroupChange={(id) => {
            const next = groups.find((g) => g.id === id);
            if (next) selectGroup(next, prefill.officersOf(prefill.choice));
          }}
          onSelectedChange={(ids) =>
            form.setValue("memberIds", [...ids], { shouldValidate: true })
          }
          onGroupCreated={(created) => {
            setGroups((gs) =>
              [...gs, created].sort((a, b) => a.name.localeCompare(b.name)),
            );
            // A group made for this request: everyone in it, or the source's officers.
            const officers = prefill.officersOf(prefill.choice);
            form.setValue("groupId", created.id, { shouldValidate: true });
            form.setValue(
              "memberIds",
              (officers
                ? onOfficers(created.members, officers)
                : created.members
              ).map((m) => m.id),
              { shouldValidate: true },
            );
          }}
          choice={prefill.choice}
          onChoose={prefill.choose}
          excelFileName={prefill.excel?.fileName ?? null}
          copySources={copySources}
          rows={worksheetRows(prefill.rows, members)}
          problems={problems}
          onBack={() => setStep("template")}
          onLaunch={() => setConfirming(true)}
        />
      </div>

      <ConfirmLaunchDialog
        open={confirming}
        onBack={() => setConfirming(false)}
        onConfirm={launch}
        pending={pending}
        disabled={problems.length > 0}
        name={name}
        recipients={members.length}
        deadline={deadline}
      />
    </div>
  );
}
