import "server-only";

import { asc, eq, ilike, or, sql } from "drizzle-orm";

import { people, sessions, users } from "@/db/schema";
import { type Db, getDb, type Tx } from "@/lib/db";

import { type Actor, recordAudit } from "./audit";

export type AccountRow = {
  personId: string;
  name: string;
  email: string;
  department: string | null;
  userId: string | null;
  status: "pending" | "active" | "disabled" | null;
  isPmo: boolean;
  isSuperAdmin: boolean;
  lastLoginAt: Date | null;
  lockedUntil: Date | null;
};

/** Everyone in the people directory plus their account (if any); the super admin is a person too. */
export async function listAccounts(q?: string): Promise<AccountRow[]> {
  const term = q?.trim() ? `%${q.trim()}%` : null;
  return getDb()
    .select({
      personId: people.id,
      name: people.name,
      email: people.email,
      department: people.department,
      userId: users.id,
      status: users.status,
      isPmo: sql<boolean>`coalesce(${users.isPmo}, false)`,
      isSuperAdmin: sql<boolean>`coalesce(${users.isSuperAdmin}, false)`,
      lastLoginAt: users.lastLoginAt,
      lockedUntil: users.lockedUntil,
    })
    .from(people)
    .leftJoin(users, eq(users.personId, people.id))
    .where(
      term
        ? or(ilike(people.name, term), ilike(people.email, term))
        : undefined,
    )
    .orderBy(asc(sql`lower(${people.name})`));
}

async function emailTaken(
  email: string,
  exec: Db | Tx = getDb(),
): Promise<boolean> {
  const [row] = await exec
    .select({ id: people.id })
    .from(people)
    .where(eq(sql`lower(${people.email})`, email.toLowerCase()))
    .limit(1);
  return Boolean(row);
}

/**
 * Creates a pending account for a new or existing person; their email is how they sign in. The
 * password comes from the setup link.
 */
export async function createAccount(
  actor: Actor,
  input: {
    personId?: string;
    person?: { name: string; email: string; department: string | null };
    isPmo: boolean;
  },
): Promise<
  | { ok: true; userId: string; name: string; email: string }
  | { ok: false; reason: string }
> {
  return getDb().transaction(async (tx) => {
    let personId = input.personId;
    let name: string;
    let email: string;
    if (personId) {
      const [p] = await tx
        .select({ name: people.name, email: people.email })
        .from(people)
        .where(eq(people.id, personId));
      if (!p) return { ok: false, reason: "Person not found" };
      const [existing] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.personId, personId));
      if (existing)
        return { ok: false, reason: "This person already has an account" };
      ({ name, email } = p);
    } else if (input.person) {
      email = input.person.email.trim();
      if (await emailTaken(email, tx))
        return {
          ok: false,
          reason:
            "Someone in the directory already has that email — activate them instead",
        };
      const [p] = await tx
        .insert(people)
        .values({ ...input.person, email })
        .returning({ id: people.id, name: people.name });
      personId = p.id;
      name = p.name;
    } else return { ok: false, reason: "A person is required" };

    const [user] = await tx
      .insert(users)
      .values({ personId, isPmo: input.isPmo, status: "pending" })
      .returning({ id: users.id });
    await recordAudit(tx, {
      actor,
      action: input.personId ? "account.activate" : "account.create",
      entityType: "account",
      entityId: user.id,
      summary: `${input.personId ? "Activated" : "Created"} account for ${name} <${email}>${input.isPmo ? " (PMO)" : ""}`,
    });
    return { ok: true, userId: user.id, name, email };
  });
}

export async function findAccount(userId: string) {
  const [row] = await getDb()
    .select({
      id: users.id,
      email: people.email,
      name: people.name,
      status: users.status,
      isPmo: users.isPmo,
      isSuperAdmin: users.isSuperAdmin,
      personId: users.personId,
    })
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .where(eq(users.id, userId));
  return row ?? null;
}

/** Who an account belongs to, for audit summaries. */
async function accountLabel(tx: Tx, userId: string): Promise<string> {
  const [row] = await tx
    .select({ name: people.name, email: people.email })
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .where(eq(users.id, userId));
  return row ? `${row.name} <${row.email}>` : "unknown account";
}

export async function setAccountDisabled(
  actor: Actor,
  userId: string,
  disabled: boolean,
): Promise<void> {
  await getDb().transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        status: disabled
          ? "disabled"
          : sql`case when ${users.passwordHash} is null then 'pending'::account_status else 'active'::account_status end`,
      })
      .where(eq(users.id, userId));
    if (disabled) await tx.delete(sessions).where(eq(sessions.userId, userId));
    await recordAudit(tx, {
      actor,
      action: disabled ? "account.disable" : "account.enable",
      entityType: "account",
      entityId: userId,
      summary: `${disabled ? "Disabled" : "Re-enabled"} account for ${await accountLabel(tx, userId)}`,
    });
  });
}

export async function setAccountPmo(
  actor: Actor,
  userId: string,
  isPmo: boolean,
): Promise<void> {
  await getDb().transaction(async (tx) => {
    await tx.update(users).set({ isPmo }).where(eq(users.id, userId));
    await recordAudit(tx, {
      actor,
      action: isPmo ? "account.grant_pmo" : "account.revoke_pmo",
      entityType: "account",
      entityId: userId,
      summary: `${isPmo ? "Granted" : "Removed"} PMO for ${await accountLabel(tx, userId)}`,
    });
  });
}

export async function auditResetLink(
  actor: Actor,
  userId: string,
  email: string,
  purpose: "setup" | "reset",
) {
  await recordAudit(getDb(), {
    actor,
    action: "account.reset_link",
    entityType: "account",
    entityId: userId,
    summary: `Issued a ${purpose} link for ${email}`,
  });
}
