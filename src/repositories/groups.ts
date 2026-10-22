import "server-only";

import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { groupMembers, groups, people } from "@/db/schema";
import { type Db, getDb, type Tx } from "@/lib/db";

import { type Actor, recordAudit } from "./audit";
import { upsertPersonInTx } from "./people";

export type GroupMember = {
  id: string;
  personId: string;
  name: string;
  email: string;
  department: string | null;
  project: string;
  approverPersonId: string;
  approverName: string;
};

export type GroupWithMembers = {
  id: string;
  name: string;
  description: string | null;
  members: GroupMember[];
};

const approver = alias(people, "approver");

/** Group members with their person and approver, in group order (`groupId` is for grouping only). */
function selectMembers(exec: Db | Tx) {
  return exec
    .select({
      id: groupMembers.id,
      groupId: groupMembers.groupId,
      personId: groupMembers.personId,
      name: people.name,
      email: people.email,
      department: people.department,
      project: groupMembers.project,
      approverPersonId: groupMembers.approverPersonId,
      approverName: approver.name,
    })
    .from(groupMembers)
    .innerJoin(people, eq(people.id, groupMembers.personId))
    .innerJoin(approver, eq(approver.id, groupMembers.approverPersonId));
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

/** A member's approver: an existing person, or one named with their email (and created if missing). */
type ApproverRef =
  | { approverPersonId: string }
  | { approverName: string; approverEmail: string };

export type NewGroupMember = {
  project: string;
  person: PersonRef;
  approver: ApproverRef;
};

/** A rule the group's people break once they're resolved (the form can't know it up front). */
class GroupRuleError extends Error {}

async function resolvePerson(tx: Tx, ref: PersonRef): Promise<string> {
  return "personId" in ref ? ref.personId : upsertPersonInTx(tx, ref);
}

async function resolveApprover(tx: Tx, ref: ApproverRef): Promise<string> {
  if ("approverPersonId" in ref) return ref.approverPersonId;
  if (!ref.approverName.trim() || !ref.approverEmail.trim())
    throw new GroupRuleError("Each member needs an approver with an email");
  return upsertPersonInTx(tx, {
    name: ref.approverName,
    email: ref.approverEmail,
  });
}

type GroupInput = {
  name: string;
  description: string | null;
  members: NewGroupMember[];
};

type GroupResult = { ok: true; id: string } | { ok: false; reason: string };

/** Resolves each member's people and writes them in order; returns how many were written. */
async function insertMembers(
  tx: Tx,
  groupId: string,
  members: NewGroupMember[],
): Promise<number> {
  let position = 0;
  for (const m of members) {
    const personId = await resolvePerson(tx, m.person);
    const approverPersonId = await resolveApprover(tx, m.approver);
    if (approverPersonId === personId)
      throw new GroupRuleError(
        `A member can't be their own approver (${m.project})`,
      );
    await tx.insert(groupMembers).values({
      groupId,
      personId,
      project: m.project.trim(),
      approverPersonId,
      position: position++,
    });
  }
  return position;
}

/** Runs a group write, turning a broken group rule into a refusal the form can show. */
async function groupWrite(
  run: () => Promise<GroupResult>,
): Promise<GroupResult> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof GroupRuleError) return { ok: false, reason: e.message };
    throw e;
  }
}

/**
 * 2.3 — creates a group. Uploaded people get a people record straight away (2.3); the
 * Approver resolves to (or creates) a person. 2.3 — each project is one officer's, with
 * one approver who isn't that officer; the database also refuses a project twice in a group.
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
          createdById: actor?.id ?? null,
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
 * member row (a launched worksheet keeps its own officer, project and approver), so the members
 * are rewritten in order rather than patched one by one, which also lets two members swap
 * projects without tripping the one-officer-per-project index. Launched requests are untouched.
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
          updatedAt: sql`now()`,
        })
        .where(eq(groups.id, groupId))
        .returning({ id: groups.id });
      if (!group) return { ok: false as const, reason: "Group not found" };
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
): Promise<{ ok: true } | { ok: false; reason: string }> {
  return getDb().transaction(async (tx) => {
    const [group] = await tx
      .delete(groups)
      .where(eq(groups.id, groupId))
      .returning({ name: groups.name });
    if (!group) return { ok: false as const, reason: "Group not found" };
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
        inArray(groupMembers.id, memberIds),
      ),
    )
    .orderBy(...memberOrder);
  return rows.map(({ groupId: _g, ...m }) => m);
}
