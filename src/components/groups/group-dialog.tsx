"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { UploadIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";

import {
  createGroupAction,
  parseGroupFileAction,
  updateGroupAction,
} from "@/actions/groups";
import {
  DataTable,
  type DataTableColumn,
  TwoLineCell,
} from "@/components/common/data-table";
import { DialogBody } from "@/components/common/dialog-body";
import { ErrorSummary } from "@/components/common/error-summary";
import { FileUploadButton } from "@/components/common/file-upload-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
} from "@/components/ui/empty";
import {
  Field,
  FieldError,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { GroupWithMembers } from "@/data/groups";
import { useServerAction } from "@/hooks/use-server-action";
import type { GroupUploadRow } from "@/lib/domain/group-upload";
import { errorMessages, setServerErrors } from "@/lib/forms";
import {
  type GroupFormOutput,
  type GroupFormValues,
  type GroupMemberDraft,
  groupSchema,
} from "@/lib/schemas/groups";

import { PersonPicker } from "./person-picker";

const draft = (m: Partial<GroupMemberDraft>): GroupMemberDraft => ({
  personId: null,
  name: "",
  email: null,
  department: null,
  project: "",
  approverPersonId: null,
  approverName: null,
  approverEmail: null,
  ...m,
});

/** The form's starting point: an empty group, or the saved one being edited (2.11). */
function defaultsFor(group?: GroupWithMembers): GroupFormValues {
  if (!group) return { name: "", members: [] };
  return {
    name: group.name,
    description: group.description,
    members: group.members.map((m) =>
      draft({
        personId: m.personId,
        name: m.name,
        email: m.email,
        department: m.department,
        project: m.project,
        approverPersonId: m.approverPersonId,
        approverName: m.approverName,
      }),
    ),
  };
}

/**
 * 2.3 / 2.11 — create a group, or edit a saved one (`group`): manually or from a CSV / Excel list
 * (Name, Email, Department, Project, Approver, Approver Email). An edit mounts a fresh dialog per
 * group, so the form always starts from that group's saved state.
 */
export function GroupDialog({
  group,
  open,
  onOpenChange,
  onSaved,
}: {
  group?: GroupWithMembers;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSaved: (g: GroupWithMembers) => void;
}) {
  const editing = Boolean(group);
  const form = useForm<GroupFormValues, unknown, GroupFormOutput>({
    resolver: zodResolver(groupSchema),
    defaultValues: defaultsFor(group),
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "members",
  });
  const members = useWatch({ control: form.control, name: "members" });
  // RHF’s controlled field array: `fields` gives stable row ids, `members` the current values
  // (it can lag a render behind an append, hence the spread).
  const rows = fields.map((row, i) => ({ ...row, ...members[i] }));
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const { pending, run } = useServerAction();

  const reset = () => {
    form.reset(defaultsFor(group));
    setUploadErrors([]);
  };

  const onUploaded = (d: { members: GroupUploadRow[]; errors: string[] }) => {
    setUploadErrors(d.errors);
    append(
      d.members.map((m) =>
        draft({
          name: m.name,
          email: m.email,
          department: m.department,
          project: m.project,
          approverName: m.approver,
          approverEmail: m.approverEmail,
        }),
      ),
    );
  };

  const save = form.handleSubmit((values) =>
    run(
      () =>
        group ? updateGroupAction(group.id, values) : createGroupAction(values),
      {
        refresh: false,
        success: (g) => `Group "${g.name}" ${editing ? "updated" : "created"}`,
        onError: (f) => setServerErrors(form.setError, f),
        onSuccess: (g) => {
          onSaved(g);
          // A created group starts over; an edited one now is its saved state.
          form.reset(defaultsFor(editing ? g : undefined));
          setUploadErrors([]);
          onOpenChange(false);
        },
      },
    ),
  );

  // Columns close over the form, so they’re built in the component.
  const memberColumns: DataTableColumn<(typeof rows)[number]>[] = [
    {
      id: "name",
      header: "Name",
      cell: ({ row: { original: m } }) => (
        <TwoLineCell
          title={m.name}
          detail={m.department || (m.personId ? "" : "New person")}
        />
      ),
    },
    {
      id: "email",
      header: "Email *",
      meta: { className: "min-w-48" },
      // A person already in the directory has theirs; a new one needs it typed in.
      cell: ({ row: { original: m, index } }) =>
        m.personId ? (
          (m.email ?? "—")
        ) : (
          <Controller
            name={`members.${index}.email`}
            control={form.control}
            render={({ field, fieldState }) => (
              <Input
                {...field}
                value={field.value ?? ""}
                type="email"
                placeholder="name@agency.gov.sg"
                aria-label={`Email for ${m.name}`}
                aria-invalid={fieldState.invalid}
              />
            )}
          />
        ),
    },
    {
      id: "project",
      header: "Project *",
      cell: ({ row: { original: m, index } }) => (
        <Controller
          name={`members.${index}.project`}
          control={form.control}
          render={({ field, fieldState }) => (
            <Input
              {...field}
              placeholder="Project name"
              aria-label={`Project for ${m.name}`}
              aria-invalid={fieldState.invalid}
            />
          )}
        />
      ),
    },
    {
      id: "approver",
      header: "Approving Officer *",
      meta: { className: "min-w-48" },
      cell: ({ row: { original: m, index } }) => {
        const setApprover = (personId: string | null, name: string) => {
          form.setValue(`members.${index}.approverPersonId`, personId);
          form.setValue(`members.${index}.approverName`, name);
          form.setValue(`members.${index}.approverEmail`, null);
        };
        return (
          <div className="flex flex-col gap-1">
            <PersonPicker
              value={m.approverName ? { name: m.approverName } : null}
              placeholder="Choose the approver"
              excludeIds={m.personId ? [m.personId] : []}
              onPick={(p) => setApprover(p.id, p.name)}
              onCreateNew={(n) => setApprover(null, n)}
            />
            {m.approverName && !m.approverPersonId && (
              <Controller
                name={`members.${index}.approverEmail`}
                control={form.control}
                render={({ field, fieldState }) => (
                  <Input
                    {...field}
                    value={field.value ?? ""}
                    type="email"
                    placeholder="Approver's email"
                    aria-label={`Email for ${m.approverName}`}
                    aria-invalid={fieldState.invalid}
                  />
                )}
              />
            )}
          </div>
        );
      },
    },
    {
      id: "remove",
      meta: { className: "w-10" },
      cell: ({ row: { original: m, index } }) => (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Remove ${m.name}`}
          onClick={() => remove(index)}
        >
          <XIcon />
        </Button>
      ),
    },
  ];

  // The group name shows its own error; everything else is listed under the table.
  const memberErrors = errorMessages({
    members: form.formState.errors.members,
    root: form.formState.errors.root,
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-3xl">
        <form onSubmit={save} className="contents">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit group" : "Create new group"}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? "Rename the group or change its members. Requests already launched are not affected."
                : "Add people manually or import a CSV / Excel list."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Controller
              name="name"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="group-name">Group name *</FieldLabel>
                  <Input
                    {...field}
                    id="group-name"
                    placeholder="e.g. Project Management Team"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Group members</span>
              <Badge variant="secondary">{fields.length} members</Badge>
            </div>
            <PersonPicker
              onPick={(p) =>
                append(
                  draft({
                    personId: p.id,
                    name: p.name,
                    email: p.email,
                    department: p.department,
                  }),
                )
              }
              onCreateNew={(name) => append(draft({ name }))}
            />
            <FieldSeparator className="text-xs">
              or import a list
            </FieldSeparator>
            <Empty className="gap-3 border border-dashed p-4 md:p-4">
              <EmptyHeader>
                <EmptyDescription>
                  Columns: Name, Email, Department, Project, Approver and
                  Approver Email
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <FileUploadButton
                  type="button"
                  variant="outline"
                  size="sm"
                  accept=".csv,.xlsx"
                  icon={<UploadIcon />}
                  parse={parseGroupFileAction}
                  success={(d, file) =>
                    d.members.length
                      ? `Added ${d.members.length} member(s) from ${file.name}`
                      : ""
                  }
                  onParsed={onUploaded}
                >
                  Upload CSV or Excel
                </FileUploadButton>
              </EmptyContent>
            </Empty>
            <ErrorSummary
              title="Some rows were skipped"
              problems={uploadErrors}
              limit={8}
            />

            {fields.length === 0 ? (
              <Empty className="border p-6 md:p-6">
                <EmptyHeader>
                  <EmptyDescription>
                    Members you add will appear here.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <DataTable
                columns={memberColumns}
                data={rows}
                getRowId={(row) => row.id}
                noun="members"
              />
            )}
            <FieldError errors={memberErrors.map((message) => ({ message }))} />
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Spinner />}
              {editing ? "Save changes" : "Create group"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
