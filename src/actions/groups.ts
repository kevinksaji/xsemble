"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { type ActionResult, fail, ok, zodFail } from "@/lib/action-result";
import { actorOf, requirePmo } from "@/lib/auth/dal";
import {
  type GroupUploadRow,
  parseGroupUpload,
} from "@/lib/domain/group-upload";
import { groupSchema } from "@/lib/schemas/groups";
import { readSheetUpload } from "@/lib/spreadsheet";
import {
  createGroup,
  deleteGroup,
  getGroupWithMembers,
  groupNameTaken,
  type GroupWithMembers,
  type NewGroupMember,
  updateGroup,
} from "@/repositories/groups";
import { type PersonSummary, searchPeople } from "@/repositories/people";

/** The dialog's members as repository input: existing people by id, new ones by name and email. */
function toNewMembers(
  members: z.output<typeof groupSchema>["members"],
): NewGroupMember[] {
  return members.map((m) => ({
    project: m.project,
    person: m.personId
      ? { personId: m.personId }
      : { name: m.name, email: m.email ?? "", department: m.department },
    approver: m.approverPersonId
      ? { approverPersonId: m.approverPersonId }
      : {
          approverName: m.approverName ?? "",
          approverEmail: m.approverEmail ?? "",
        },
  }));
}

/** The saved group, reloaded for the dialog's caller; shared by create and update. */
async function savedGroup(id: string): Promise<ActionResult<GroupWithMembers>> {
  const group = await getGroupWithMembers(id);
  revalidatePath("/groups");
  return group ? ok(group) : fail("Group saved, but couldn't be reloaded");
}

/** 2.3 — create a group; it's immediately available in the current request and kept for later. */
export async function createGroupAction(
  input: unknown,
): Promise<ActionResult<GroupWithMembers>> {
  const user = await requirePmo();
  const parsed = groupSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  if (await groupNameTaken(parsed.data.name)) return nameTaken();
  const created = await createGroup(actorOf(user), {
    ...parsed.data,
    members: toNewMembers(parsed.data.members),
  });
  return created.ok ? savedGroup(created.id) : fail(created.reason);
}

/** 2.11 — rename a group and replace its members. Launched requests are not changed. */
export async function updateGroupAction(
  groupId: string,
  input: unknown,
): Promise<ActionResult<GroupWithMembers>> {
  const user = await requirePmo();
  const id = z.uuid().safeParse(groupId);
  if (!id.success) return fail("Group not found");
  const parsed = groupSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  if (await groupNameTaken(parsed.data.name, id.data)) return nameTaken();
  const updated = await updateGroup(actorOf(user), id.data, {
    ...parsed.data,
    members: toNewMembers(parsed.data.members),
  });
  return updated.ok ? savedGroup(updated.id) : fail(updated.reason);
}

/** 2.11 — delete a group. Requests already launched from it keep their worksheets. */
export async function deleteGroupAction(
  groupId: string,
): Promise<ActionResult> {
  const user = await requirePmo();
  const id = z.uuid().safeParse(groupId);
  if (!id.success) return fail("Group not found");
  const deleted = await deleteGroup(actorOf(user), id.data);
  if (!deleted.ok) return fail(deleted.reason);
  revalidatePath("/groups");
  return ok();
}

const nameTaken = () =>
  fail("A group with this name already exists", {
    name: "Group names must be unique",
  });

/** 2.3 — bulk upload of officers from CSV or Excel (Name, Email, Department, Project, Approver, Approver Email). */
export async function parseGroupFileAction(
  formData: FormData,
): Promise<ActionResult<{ members: GroupUploadRow[]; errors: string[] }>> {
  await requirePmo();
  const sheet = await readSheetUpload(formData, { requireHeaders: false });
  return sheet.ok
    ? ok(parseGroupUpload(sheet.data.headers, sheet.data.rows))
    : sheet;
}

export async function searchPeopleAction(q: string): Promise<PersonSummary[]> {
  await requirePmo();
  return searchPeople(z.string().max(100).catch("").parse(q), 15);
}
