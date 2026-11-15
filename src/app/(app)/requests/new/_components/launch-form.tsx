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
import { keepTicks } from "@/lib/domain/group-ticks";
import { worksheetRows } from "@/lib/domain/worksheet-rows";
import type { ActionFailure } from "@/lib/errors/result";
import { errorMessages, type Problem, problemsFrom } from "@/lib/forms";
import {
  type LaunchFormOutput,
  launchFormSchema,
  type LaunchFormValues,
} from "@/lib/schemas/requests";
import { templateFormSchema } from "@/lib/schemas/templates";

import { ConfirmLaunchDialog } from "./confirm-launch-dialog";
import { RecipientsPrefillStep } from "./recipients-prefill-step";
import { TemplateDetailsStep } from "./template-details-step";
import type { TemplateOption } from "./template-step";
import { useLaunchPrefill } from "./use-launch-prefill";

/** 2.1 — the three ways to start: a saved template as it is, an edited copy of one, or a new template. */
export type LaunchStart = "existing" | "copy" | "blank";

type LaunchStep = "template" | "prefill";

/** The launch form's fields on step one; the rest (group, recipients) are on step two. */
const STEP_ONE_FIELDS = ["name", "description", "deadlineDate"] as const;
const isStepOneField = (path: string) =>
  (STEP_ONE_FIELDS as readonly string[]).includes(path);

const CHOOSE_TEMPLATE = "Choose a template";

export type TemplateDraft = {
  name: string;
  fields: TemplateField[];
  /** 2.10 — the saved template a copy was made from, so its earlier requests can pre-fill. */
  copiedFromId: string | null;
};

/**
 * 2.1 / 2.2 / 2.3 / 2.7 / 2.10 — launching a request in two steps: the template and details, then
 * the recipients and pre-fill. A new template is saved only when the request launches, so both
 * steps stay mounted and nothing entered is lost moving between them. A request goes to one group
 * (2.1), whose recipients the PMO ticks. Pre-fill never changes them: pre-filling from either
 * source needs the ticked recipients to be exactly the source's officers (its PMC column).
 *
 * Each step is checked when the PMO finishes it (Next, Launch request), and its problems show on
 * that step only: an error summary at the top and an error at each field (SGDS). After the first
 * try they update as the PMO fixes them. Buttons are never disabled to stop a submit.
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
  const templateNames = useMemo(
    () => templates.map((t) => t.name),
    [templates],
  );
  // 2.1 — a new template's name must be free (ignoring case); the launch checks again.
  const templateForm = useTemplateForm(
    draft ?? { name: "", fields: [] },
    designing ? templateNames : undefined,
  );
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
  /** Whether each step has been submitted (Next / Launch request); its problems show from then. */
  const [triedOne, setTriedOne] = useState(false);
  /** Counts Launch request clicks, so each refused try moves focus to the summary again. */
  const [launchTries, setLaunchTries] = useState(0);
  const { pending, run } = useServerAction();

  const group = groups.find((g) => g.id === groupId) ?? null;
  const members = useMemo(
    () => group?.members.filter((m) => memberIds.includes(m.id)) ?? [],
    [group, memberIds],
  );
  /** Chooses a group with everyone in it ticked; the PMO unticks anyone who should not receive it. */
  const selectGroup = (target: GroupWithMembers) => {
    form.setValue("groupId", target.id);
    form.setValue(
      "memberIds",
      target.members.map((m) => m.id),
    );
  };
  const prefill = useLaunchPrefill({ fields, copyPreview, members });

  const { errors } = form.formState;
  const stepOneProblems: Problem[] = triedOne
    ? [
        ...(!designing && !template ? [{ message: CHOOSE_TEMPLATE }] : []),
        ...(designing
          ? problemsFrom(templateForm.formState.errors, templateForm.setFocus)
          : []),
        ...problemsFrom(
          {
            name: errors.name,
            description: errors.description,
            deadlineDate: errors.deadlineDate,
          },
          form.setFocus,
        ),
      ]
    : [];
  const stepTwoProblems: Problem[] =
    launchTries > 0
      ? [
          ...[errors.groupId?.message, errors.memberIds?.message]
            .filter((m): m is string => Boolean(m))
            .map((message) => ({ message })),
          ...prefill.problems.map((message) => ({ message })),
          // Why the server refused the launch, when it is not about one field.
          ...errorMessages(errors.root).map((message) => ({ message })),
        ]
      : [];

  // After a step's first try, its problems follow the PMO's fixes.
  useEffect(() => {
    if (!triedOne) return;
    void form.trigger([...STEP_ONE_FIELDS]);
    if (designing) void templateForm.trigger();
  }, [
    triedOne,
    designing,
    name,
    description,
    deadline,
    draftName,
    draftFields,
    form,
    templateForm,
  ]);
  useEffect(() => {
    if (launchTries > 0) void form.trigger(["groupId", "memberIds"]);
  }, [launchTries, groupId, memberIds, form]);
  // A refusal from the server is about what was sent; changing it lets the PMO try again.
  useEffect(() => {
    form.clearErrors("root");
  }, [groupId, memberIds, prefill.choice, prefill.rows, form]);

  /** Step one is finished: check it, then go on, or stay with focus on the first problem. */
  const next = async () => {
    const templateOk = designing
      ? await templateForm.trigger(undefined, { shouldFocus: true })
      : Boolean(template);
    const detailsOk = await form.trigger([...STEP_ONE_FIELDS], {
      shouldFocus: templateOk,
    });
    setTriedOne(true);
    if (templateOk && detailsOk) {
      setStep("prefill");
      window.scrollTo({ top: 0 });
    }
  };

  /** Step two is finished: check it, then confirm, or stay with focus on the summary. */
  const tryLaunch = async () => {
    const recipientsOk = await form.trigger(["groupId", "memberIds"]);
    setLaunchTries((n) => n + 1);
    if (recipientsOk && prefill.problems.length === 0) setConfirming(true);
  };

  /** A refused launch shows on the step holding the fields it is about (SGDS). */
  const showRefusal = (f: ActionFailure) => {
    setConfirming(false);
    if (f.code === "template_name_taken") {
      templateForm.setError("name", { type: "server", message: f.message });
      setStep("template");
      requestAnimationFrame(() => templateForm.setFocus("name"));
      return;
    }
    const { "": general = [], ...named } = f.fieldErrors ?? {};
    const paths = Object.keys(named);
    for (const path of paths) {
      const message = named[path].join(" ");
      if (path.startsWith("template."))
        templateForm.setError(path.slice("template.".length) as "name", {
          type: "server",
          message,
        });
      else form.setError(path as "name", { type: "server", message });
    }
    const first = paths[0];
    if (first && (first.startsWith("template.") || isStepOneField(first))) {
      setStep("template");
      requestAnimationFrame(() =>
        first.startsWith("template.")
          ? templateForm.setFocus(first.slice("template.".length) as "name")
          : form.setFocus(first as "name"),
      );
      return;
    }
    [
      ...new Set([...(paths.length === 0 ? [f.message] : []), ...general]),
    ].forEach((message, i) =>
      form.setError(`root.server${i === 0 ? "" : i}`, {
        type: "server",
        message,
      }),
    );
    setLaunchTries((n) => n + 1);
  };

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
            copiedFromTemplateId: draft?.copiedFromId ?? null,
          }
        : null
      : template
        ? { kind: "existing" as const, templateId: template.id }
        : null;
    // Step one was checked before step two opened; this is a backstop.
    if (!chosen) {
      setConfirming(false);
      setStep("template");
      return;
    }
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
        inline: true,
        onError: showRefusal,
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
          templateForm={templateForm}
          detailsForm={form}
          // 2.7 — a new template's imported rows become its pre-fill, shown and changed on step two.
          onImported={(r) => {
            if (r.rows.length > 0)
              prefill.setExcel({ fileName: r.fileName, rows: r.rows });
          }}
          problems={stepOneProblems}
          templateError={
            triedOne && !designing && !template ? CHOOSE_TEMPLATE : undefined
          }
          onNext={next}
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
            if (next) selectGroup(next);
          }}
          onSelectedChange={(ids) => form.setValue("memberIds", [...ids])}
          onGroupCreated={(created) => {
            setGroups((gs) =>
              [...gs, created].sort((a, b) => a.name.localeCompare(b.name)),
            );
            selectGroup(created);
          }}
          onGroupUpdated={(updated) => {
            const before = groups.find((g) => g.id === updated.id);
            setGroups((gs) =>
              gs
                .map((g) => (g.id === updated.id ? updated : g))
                .sort((a, b) => a.name.localeCompare(b.name)),
            );
            // 2.11 — ticks follow the person: whoever stays keeps theirs, whoever is new is ticked.
            if (updated.id === groupId && before)
              form.setValue(
                "memberIds",
                keepTicks(before.members, updated.members, memberIds),
              );
          }}
          choice={prefill.choice}
          onChoose={prefill.choose}
          excel={prefill.excel}
          onExcelLoaded={prefill.setExcel}
          copySources={copySources}
          rows={worksheetRows(prefill.rows, members)}
          problems={stepTwoProblems}
          focusKey={launchTries}
          groupError={launchTries > 0 ? errors.groupId?.message : undefined}
          membersError={launchTries > 0 ? errors.memberIds?.message : undefined}
          prefillErrors={launchTries > 0 ? prefill.problems : []}
          onBack={() => setStep("template")}
          onLaunch={tryLaunch}
        />
      </div>

      <ConfirmLaunchDialog
        open={confirming}
        onBack={() => setConfirming(false)}
        onConfirm={launch}
        pending={pending}
        name={name}
        recipients={members.length}
        deadline={deadline}
      />
    </div>
  );
}
