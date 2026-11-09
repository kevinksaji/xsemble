"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { actorOf, requirePmo } from "@/lib/auth/dal";
import { defineAction } from "@/lib/define-action";
import { parseGroupUpload } from "@/lib/domain/group-upload";
import { failure, ok } from "@/lib/errors/result";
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
    person: m.personId
      ? { personId: m.personId }
      : { name: m.name, email: m.email ?? "", department: m.department },
  }));
}

/** The saved group, reloaded for the dialog's caller; shared by create and update. */
async function savedGroup(id: string): Promise<GroupWithMembers> {
  const group = await getGroupWithMembers(id);
  // Just written in a committed transaction: missing now is a bug, not a user error.
  if (!group)
    throw new Error(`Group ${id} was saved but could not be reloaded`);
  revalidatePath("/groups");
  return group;
}

const nameTaken = () => failure("group_name_taken", { field: "name" });

/** 2.3 — create a group; it's immediately available in the current request and kept for later. */
export const createGroupAction = defineAction(
  { name: "groups.create", auth: requirePmo, input: groupSchema },
  async (group, { user }) => {
    if (await groupNameTaken(group.name)) return nameTaken();
    const created = await createGroup(actorOf(user), {
      ...group,
      members: toNewMembers(group.members),
    });
    return created.ok ? ok(await savedGroup(created.id)) : created;
  },
);

/** 2.11 — rename a group and replace its members. Launched requests are not changed. */
export const updateGroupAction = defineAction(
  {
    name: "groups.update",
    auth: requirePmo,
    input: groupSchema.extend({ groupId: z.uuid() }),
  },
  async ({ groupId, ...group }, { user }) => {
    if (await groupNameTaken(group.name, groupId)) return nameTaken();
    const updated = await updateGroup(actorOf(user), groupId, {
      ...group,
      members: toNewMembers(group.members),
    });
    return updated.ok ? ok(await savedGroup(updated.id)) : updated;
  },
);

/** 2.11 — delete a group. Requests already launched from it keep their worksheets. */
export const deleteGroupAction = defineAction(
  { name: "groups.delete", auth: requirePmo, input: z.uuid() },
  async (groupId, { user }) => {
    const deleted = await deleteGroup(actorOf(user), groupId);
    if (!deleted.ok) return deleted;
    revalidatePath("/groups");
    return ok();
  },
);

/** 2.3 — bulk upload of officers from CSV or Excel (Name, Email, Department). */
export const parseGroupFileAction = defineAction(
  {
    name: "groups.parse_file",
    auth: requirePmo,
    input: z.instanceof(FormData),
  },
  async (formData) => {
    const sheet = await readSheetUpload(formData, { requireHeaders: false });
    return sheet.ok
      ? ok(parseGroupUpload(sheet.data.headers, sheet.data.rows))
      : sheet;
  },
);

/** A read for the person picker, so it returns data rather than a result. */
export async function searchPeopleAction(q: string): Promise<PersonSummary[]> {
  await requirePmo();
  return searchPeople(z.string().max(100).catch("").parse(q), 15);
}
