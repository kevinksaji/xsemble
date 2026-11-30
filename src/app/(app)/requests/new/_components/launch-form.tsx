"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { RocketIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { launchRequestAction } from "@/actions/requests";
import { ErrorSummary } from "@/components/common/error-summary";
import { GroupMemberPicker } from "@/components/groups/group-member-picker";
import { ActionBar } from "@/components/layout/action-bar";
import { PageHeader } from "@/components/layout/page-header";
import {
  TemplateBuilder,
  TemplateImportButton,
  TemplateNameField,
  useTemplateForm,
} from "@/components/templates/template-builder";
import { Button } from "@/components/ui/button";
import type { GroupWithMembers } from "@/data/groups";
import type { CopyPreview, CopySource } from "@/data/requests";
import { useServerAction } from "@/hooks/use-server-action";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes-warning";
import { DEFAULT_APPROVAL_LEVELS } from "@/lib/domain/approval-levels";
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
import { PrefillSourceCard } from "./prefill-source-card";
import { RequestDetailsCard } from "./request-details-card";
import {
  type TemplateOption,
  TemplatePicker,
  TemplatePreviewCard,
} from "./template-step";
import { useLaunchPrefill } from "./use-launch-prefill";
import { WorksheetsTable } from "./worksheets-table";

/** 2.1 — the three ways to start: a saved template as it is, an edited copy of one, or a new template. */
export type LaunchStart = "existing" | "copy" | "blank";

/** The request's own details (name, description, deadline). */
const DETAILS_FIELDS = [
  "name",
  "description",
  "deadlineDate",
  "approvalLevels",
] as const;
/** Whether a field path belongs to the request's details, e.g. `approvalLevels.1.name`. */
const isDetailsPath = (path: string) =>
  DETAILS_FIELDS.some((f) => path === f || path.startsWith(`${f}.`));

const CHOOSE_TEMPLATE = "Choose a template";

export type TemplateDraft = {
  name: string;
  fields: TemplateField[];
  /** 2.10 — the saved template a copy was made from, so its earlier requests can pre-fill. */
  copiedFromId: string | null;
};

/**
 * 2.1 / 2.2 / 2.3 / 2.7 / 2.10 — launching a request on one page, in this order: the request's
 * details (starting with its template), the template's columns and preview, the pre-fill with a preview of the worksheets it creates, then the
 * recipients. A new template is saved only when the request launches. A request goes to one group
 * (2.1), whose recipients the PMO ticks. Pre-fill never changes them: pre-filling from either
 * source needs the ticked recipients to be exactly the source's officers (its PMC column).
 *
 * The page is checked when the PMO clicks Launch request: its problems are listed in an error
 * summary at the top and shown at each field (SGDS). After the first try they update as the PMO
 * fixes them. The Launch button is never disabled to stop a submit.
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
  /** The page's title and description: what this way of starting is. */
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
      approvalLevels: DEFAULT_APPROVAL_LEVELS.map((level) => ({ ...level })),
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
  const [name, description, deadline, groupId, memberIds, approvalLevels] =
    useWatch({
      control: form.control,
      name: [
        "name",
        "description",
        "deadlineDate",
        "groupId",
        "memberIds",
        "approvalLevels",
      ],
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

  const [groups, setGroups] = useState(initialGroups);
  const [confirming, setConfirming] = useState(false);
  /** Launch request clicks: the page's problems show from the first one. */
  const [tries, setTries] = useState(0);
  /** Refused tries with no field to focus: each moves focus to the summary. */
  const [summaryFocus, setSummaryFocus] = useState(0);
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
  const problems: Problem[] =
    tries > 0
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
              approvalLevels: errors.approvalLevels,
            },
            form.setFocus,
          ),
          ...prefill.problems.map((message) => ({ message })),
          ...[errors.groupId?.message, errors.memberIds?.message]
            .filter((m): m is string => Boolean(m))
            .map((message) => ({ message })),
          // Why the server refused the launch, when it is not about one field.
          ...errorMessages(errors.root).map((message) => ({ message })),
        ]
      : [];

  // After the first try, the problems follow the PMO's fixes.
  useEffect(() => {
    if (tries === 0) return;
    void form.trigger([...DETAILS_FIELDS, "groupId", "memberIds"]);
    if (designing) void templateForm.trigger();
  }, [
    tries,
    designing,
    name,
    description,
    deadline,
    groupId,
    memberIds,
    approvalLevels,
    draftName,
    draftFields,
    form,
    templateForm,
  ]);
  // A refusal from the server is about what was sent; changing it lets the PMO try again.
  useEffect(() => {
    form.clearErrors("root");
  }, [groupId, memberIds, prefill.choice, prefill.rows, form]);

  /**
   * The page is finished: check everything, then confirm. Otherwise focus goes to the first
   * field with a problem, or to the summary when the problems are not tied to a field.
   */
  const tryLaunch = async () => {
    const templateOk = designing
      ? await templateForm.trigger(undefined, { shouldFocus: true })
      : Boolean(template);
    const detailsOk = await form.trigger([...DETAILS_FIELDS], {
      shouldFocus: templateOk,
    });
    const recipientsOk = await form.trigger(["groupId", "memberIds"]);
    setTries((n) => n + 1);
    if (
      templateOk &&
      detailsOk &&
      recipientsOk &&
      prefill.problems.length === 0
    )
      setConfirming(true);
    else if (!(designing && !templateOk) && !(templateOk && !detailsOk))
      setSummaryFocus((n) => n + 1);
  };

  /** A refused launch shows at the fields it is about, or in the summary (SGDS). */
  const showRefusal = (f: ActionFailure) => {
    setConfirming(false);
    if (f.code === "template_name_taken") {
      templateForm.setError("name", { type: "server", message: f.message });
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
    if (first && (first.startsWith("template.") || isDetailsPath(first))) {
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
    setTries((n) => n + 1);
    setSummaryFocus((n) => n + 1);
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
    // The page was checked before the confirmation opened; this is a backstop.
    if (!chosen) {
      setConfirming(false);
      return;
    }
    run(
      () =>
        launchRequestAction({
          name: values.name,
          description: values.description,
          deadlineDate: values.deadlineDate,
          approvalLevels: values.approvalLevels,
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
      <PageHeader
        crumbs={[{ label: "Requests", href: "/requests" }]}
        title={heading.title}
        description={heading.description}
      />

      <ErrorSummary
        title="Fix these before you launch"
        problems={problems}
        focusKey={summaryFocus}
      />

      {/* 1 — the request's details, starting with its template. */}
      <RequestDetailsCard
        form={form}
        template={
          start === "existing" ? (
            <TemplatePicker
              mode="existing"
              templates={templates}
              template={template}
              error={tries > 0 && !template ? CHOOSE_TEMPLATE : undefined}
            />
          ) : (
            <TemplateNameField
              form={templateForm}
              description="Saved to the Templates page when the request launches."
            />
          )
        }
        description={
          start === "blank"
            ? "To start from a spreadsheet, use Import columns from Excel: its headers become the template's columns and its rows pre-fill this request."
            : undefined
        }
        action={
          start === "blank" && (
            <TemplateImportButton
              form={templateForm}
              withRows
              // 2.7 — the imported rows become the pre-fill, shown in the pre-fill card.
              onImported={(r) => {
                if (r.rows.length > 0)
                  prefill.setExcel({
                    fileName: r.fileName,
                    rows: r.rows,
                    importedWithColumns: true,
                  });
              }}
            />
          )
        }
      />

      {/* The template's columns, and the worksheet officers will see. */}
      {start === "existing" ? (
        template && <TemplatePreviewCard fields={template.fields} />
      ) : (
        <TemplateBuilder form={templateForm} nameCard={false} summary={false} />
      )}

      {/* 2 — what the worksheets start with, and a preview of them. */}
      <PrefillSourceCard
        fields={fields}
        choice={prefill.choice}
        onChoose={prefill.choose}
        excel={prefill.excel}
        onExcelLoaded={prefill.setExcel}
        copySources={copySources}
        errors={tries > 0 ? prefill.problems : []}
      />
      <WorksheetsTable
        fields={fields}
        rows={worksheetRows(prefill.rows, group ? members : null)}
      />

      {/* 3 — who receives it. */}
      <GroupMemberPicker
        groups={groups}
        groupId={groupId}
        onGroupChange={(id) => {
          const next = groups.find((g) => g.id === id);
          if (next) selectGroup(next);
        }}
        selected={new Set(memberIds)}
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
        groupError={tries > 0 ? errors.groupId?.message : undefined}
        membersError={tries > 0 ? errors.memberIds?.message : undefined}
      />

      <ActionBar className="justify-end">
        <Button
          variant="ghost"
          render={<Link href="/requests" />}
          nativeButton={false}
        >
          Cancel
        </Button>
        <Button onClick={tryLaunch}>
          <RocketIcon />
          Launch request
        </Button>
      </ActionBar>

      <ConfirmLaunchDialog
        open={confirming}
        onBack={() => setConfirming(false)}
        onConfirm={launch}
        pending={pending}
        name={name}
        recipients={members.length}
        deadline={deadline}
        approvalLevels={approvalLevels}
      />
    </div>
  );
}
