import "server-only";

import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";

import { groupMembers, groups, people } from "@/db/schema";
import { type Db, getDb, type Tx } from "@/lib/db";
import { AppError, isAppError } from "@/lib/errors/app-error";
import { type ActionFailure, failure } from "@/lib/errors/result";

import { type Actor, recordAudit } from "./audit";
import { upsertPersonInTx } from "./people";

export type GroupMember = {
  /** The member's key within its group: their person id (a member is a person in a group). */
  id: string;
  personId: string;
  name: string;
  email: string;
  department: string | null;
};

export type GroupWithMembers = {
  id: string;
  name: string;
  description: string | null;
  members: GroupMember[];
};

/** Group members with their person, in group order (`groupId` is for grouping only). */
function selectMembers(exec: Db | Tx) {
  return exec
    .select({
      id: groupMembers.personId,
      groupId: groupMembers.groupId,
      personId: groupMembers.personId,
      name: people.name,
      email: people.email,
      department: people.department,
    })
    .from(groupMembers)
    .innerJoin(people, eq(people.id, groupMembers.personId));
}
const memberOrder = [asc(groupMembers.position), asc(people.name)] as const;

/** Attaches each group's members, which `selectMembers` returns flat. */
function withMembers(
  groupRows: Omit<GroupWithMembers, "members">[],
  memberRows: (GroupMember & { groupId: string })[],
): GroupWithMembers[] {
  return groupRows.map((g) => ({
    ...g,
    members: memberRows
      .filter((m) => m.groupId === g.id)
      .map(({ groupId: _g, ...m }) => m),
  }));
}

const groupColumns = {
  id: groups.id,
  name: groups.name,
  description: groups.description,
};

export async function listGroupsWithMembers(): Promise<GroupWithMembers[]> {
  const db = getDb();
  const [groupRows, memberRows] = await Promise.all([
    db
      .select(groupColumns)
      .from(groups)
      .orderBy(asc(sql`lower(${groups.name})`)),
    selectMembers(db).orderBy(...memberOrder),
  ]);
  return withMembers(groupRows, memberRows);
}

export async function getGroupWithMembers(
  groupId: string,
): Promise<GroupWithMembers | null> {
  const db = getDb();
  const [groupRows, memberRows] = await Promise.all([
    db.select(groupColumns).from(groups).where(eq(groups.id, groupId)),
    selectMembers(db)
      .where(eq(groupMembers.groupId, groupId))
      .orderBy(...memberOrder),
  ]);
  return withMembers(groupRows, memberRows)[0] ?? null;
}

/** Whether another group already has this name (ignoring case); `exceptId` is the group being edited. */
export async function groupNameTaken(
  name: string,
  exceptId?: string,
): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: groups.id })
    .from(groups)
    .where(
      and(
        eq(sql`lower(${groups.name})`, name.trim().toLowerCase()),
        exceptId ? ne(groups.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** A member's officer: an existing person, or a new one typed in or uploaded. */
type PersonRef =
  | { personId: string }
  | { name: string; email: string; department: string | null };

export type NewGroupMember = { person: PersonRef };

async function resolvePerson(tx: Tx, ref: PersonRef): Promise<string> {
  return "personId" in ref ? ref.personId : upsertPersonInTx(tx, ref);
}

type GroupInput = {
  name: string;
  description: string | null;
  members: NewGroupMember[];
};

type GroupResult = { ok: true; id: string } | ActionFailure;

/**
 * Resolves each member's person and writes them in order; returns how many were written. A new
 * person whose email is already a member's resolves to that same person: a rule the form can't
 * know up front, so it aborts the transaction here.
 */
async function insertMembers(
  tx: Tx,
  groupId: string,
  members: NewGroupMember[],
): Promise<number> {
  const seen = new Set<string>();
  let position = 0;
  for (const [index, m] of members.entries()) {
    const personId = await resolvePerson(tx, m.person);
    if (seen.has(personId))
      throw new AppError("group_member_repeated", {
        params: { name: "name" in m.person ? m.person.name : "A member" },
        field: `members.${index}.name`,
      });
    seen.add(personId);
    await tx.insert(groupMembers).values({
      groupId,
      personId,
      position: position++,
    });
  }
  return position;
}

/** Runs a group write; a broken group rule rolls it back and comes back as its failure. */
async function groupWrite(
  run: () => Promise<GroupResult>,
): Promise<GroupResult> {
  try {
    return await run();
  } catch (error) {
    if (isAppError(error)) return error.failure;
    throw error;
  }
}

/**
 * 2.3 — creates a group of officers. Uploaded people get a people record straight away (2.3);
 * each officer is in the group once, which the database also enforces.
 */
export function createGroup(
  actor: Actor,
  input: GroupInput,
): Promise<GroupResult> {
  return groupWrite(() =>
    getDb().transaction(async (tx) => {
      const [group] = await tx
        .insert(groups)
        .values({
          name: input.name.trim(),
          description: input.description,
        })
        .returning({ id: groups.id });
      const count = await insertMembers(tx, group.id, input.members);
      await recordAudit(tx, {
        actor,
        action: "group.create",
        entityType: "group",
        entityId: group.id,
        summary: `Created group "${input.name}" with ${count} member(s)`,
      });
      return { ok: true as const, id: group.id };
    }),
  );
}

/**
 * 2.11 — renames a group and replaces its members with the given list. Nothing else points at a
 * member row (a launched worksheet keeps its own officer), so the members are rewritten in order
 * rather than patched one by one. Launched requests are untouched.
 */
export function updateGroup(
  actor: Actor,
  groupId: string,
  input: GroupInput,
): Promise<GroupResult> {
  return groupWrite(() =>
    getDb().transaction(async (tx) => {
      const [group] = await tx
        .update(groups)
        .set({
          name: input.name.trim(),
          description: input.description,
        })
        .where(eq(groups.id, groupId))
        .returning({ id: groups.id });
      if (!group) return failure("not_found");
      await tx.delete(groupMembers).where(eq(groupMembers.groupId, groupId));
      const count = await insertMembers(tx, groupId, input.members);
      await recordAudit(tx, {
        actor,
        action: "group.update",
        entityType: "group",
        entityId: groupId,
        summary: `Updated group "${input.name}" (${count} member(s))`,
      });
      return { ok: true as const, id: groupId };
    }),
  );
}

/**
 * 2.11 — deletes a group and its members. A launched request keeps its worksheets; it just no
 * longer has a group to add officers from (`collation_requests.group_id` is set null).
 */
export async function deleteGroup(
  actor: Actor,
  groupId: string,
): Promise<{ ok: true } | ActionFailure> {
  return getDb().transaction(async (tx) => {
    const [group] = await tx
      .delete(groups)
      .where(eq(groups.id, groupId))
      .returning({ name: groups.name });
    if (!group) return failure("not_found");
    await recordAudit(tx, {
      actor,
      action: "group.delete",
      entityType: "group",
      entityId: groupId,
      summary: `Deleted group "${group.name}"`,
    });
    return { ok: true as const };
  });
}

/**
 * The members of one group, by id. Fewer rows than ids means some id isn't in that group, so a
 * caller can refuse it instead of trusting ids that came from the browser.
 */
export async function listGroupMembers(
  exec: Db | Tx,
  groupId: string,
  memberIds: string[],
): Promise<GroupMember[]> {
  if (memberIds.length === 0) return [];
  const rows = await selectMembers(exec)
    .where(
      and(
        eq(groupMembers.groupId, groupId),
        inArray(groupMembers.personId, memberIds),
      ),
    )
    .orderBy(...memberOrder);
  return rows.map(({ groupId: _g, ...m }) => m);
}
