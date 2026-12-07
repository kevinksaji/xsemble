import "server-only";

import { and, count, eq, gt, isNull, sql } from "drizzle-orm";

import {
  loginAttempts,
  people,
  sessions,
  setupTokens,
  users,
} from "@/db/schema";
import { getDb } from "@/lib/db";
import type { Role } from "@/lib/domain/roles";

import { recordAudit } from "./audit";
import { upsertPersonInTx } from "./people";

export type SessionUser = {
  id: string;
  /** The person's email: the sign-in. */
  email: string;
  name: string;
  personId: string;
  role: Role;
};

/** A user is a person: the name and email come from the directory. */
const sessionUserColumns = {
  id: users.id,
  email: people.email,
  name: people.name,
  personId: users.personId,
  role: users.role,
};

export async function findUserForLogin(email: string) {
  const [row] = await getDb()
    .select({
      ...sessionUserColumns,
      passwordHash: users.passwordHash,
      status: users.status,
      failedLoginCount: users.failedLoginCount,
      lockedUntil: users.lockedUntil,
    })
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .where(eq(sql`lower(${people.email})`, email.trim().toLowerCase()))
    .limit(1);
  return row ?? null;
}

// ─── Throttling ────────────────────────────────────────────────────────────────

/** A failed sign-in from this IP; only failures count towards the limit (successes are audited). */
export async function recordFailedLoginAttempt(ip: string): Promise<void> {
  await getDb().insert(loginAttempts).values({ ip });
}

export async function countRecentFailures(
  ip: string,
  since: Date,
): Promise<number> {
  const [{ n }] = await getDb()
    .select({ n: count() })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.ip, ip), gt(loginAttempts.createdAt, since)));
  return n;
}

export async function pruneLoginAttempts(olderThan: Date): Promise<void> {
  await getDb()
    .delete(loginAttempts)
    .where(sql`${loginAttempts.createdAt} < ${olderThan}`);
}

/** Sessions past their expiry can never be used again; signing out already deletes the rest. */
export async function pruneExpiredSessions(): Promise<void> {
  await getDb()
    .delete(sessions)
    .where(sql`${sessions.expiresAt} < now()`);
}

/**
 * Setup and reset links that can no longer be used (used, or expired) and were issued before
 * `olderThan`. Who issued a link and when it was used is in the audit history.
 */
export async function pruneSetupTokens(olderThan: Date): Promise<void> {
  await getDb()
    .delete(setupTokens)
    .where(
      sql`${setupTokens.createdAt} < ${olderThan} and (${setupTokens.usedAt} is not null or ${setupTokens.expiresAt} < now())`,
    );
}

/** Increments the failure counter; locks the account once it reaches `maxFailures`. */
export async function registerFailedLogin(
  userId: string,
  label: string,
  maxFailures: number,
  lockMs: number,
): Promise<{ locked: boolean }> {
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .update(users)
      .set({ failedLoginCount: sql`${users.failedLoginCount} + 1` })
      .where(eq(users.id, userId))
      .returning({ failedLoginCount: users.failedLoginCount });
    const locked = (row?.failedLoginCount ?? 0) >= maxFailures;
    if (locked) {
      await tx
        .update(users)
        .set({
          lockedUntil: new Date(Date.now() + lockMs),
          failedLoginCount: 0,
        })
        .where(eq(users.id, userId));
      await recordAudit(tx, {
        actor: null,
        action: "account.locked",
        entityType: "account",
        entityId: userId,
        summary: `${label} locked after ${maxFailures} failed sign-in attempts`,
      });
    }
    return { locked };
  });
}

export async function registerSuccessfulLogin(userId: string): Promise<void> {
  await getDb()
    .update(users)
    .set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() })
    .where(eq(users.id, userId));
}

// ─── Sessions ──────────────────────────────────────────────────────────────────

export async function insertSession(
  tokenHash: string,
  userId: string,
  expiresAt: Date,
): Promise<void> {
  await getDb().insert(sessions).values({ id: tokenHash, userId, expiresAt });
}

export async function findSessionUser(
  tokenHash: string,
): Promise<SessionUser | null> {
  const [row] = await getDb()
    .select(sessionUserColumns)
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(people, eq(people.id, users.personId))
    .where(
      and(
        eq(sessions.id, tokenHash),
        gt(sessions.expiresAt, new Date()),
        eq(users.status, "active"),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function deleteSession(tokenHash: string): Promise<void> {
  await getDb().delete(sessions).where(eq(sessions.id, tokenHash));
}

export async function deleteSessionsForUser(
  userId: string,
  exceptTokenHash?: string,
): Promise<void> {
  await getDb()
    .delete(sessions)
    .where(
      exceptTokenHash
        ? and(
            eq(sessions.userId, userId),
            sql`${sessions.id} <> ${exceptTokenHash}`,
          )
        : eq(sessions.userId, userId),
    );
}

// ─── Passwords & setup links ───────────────────────────────────────────────────

export async function getPasswordHash(userId: string): Promise<string | null> {
  const [row] = await getDb()
    .select({ h: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId));
  return row?.h ?? null;
}

export async function updatePassword(
  userId: string,
  passwordHash: string,
  label: string,
): Promise<void> {
  await getDb().transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        passwordHash,
        failedLoginCount: 0,
        lockedUntil: null,
      })
      .where(eq(users.id, userId));
    await recordAudit(tx, {
      actor: { id: userId, label },
      action: "account.password_set",
      entityType: "account",
      entityId: userId,
      summary: `${label} changed their password`,
    });
  });
}

const SETUP_LINK_TTL_MS = 72 * 60 * 60 * 1000;

/** Issues a new one-time link and invalidates any earlier unused ones for the account. */
export async function issueSetupToken(opts: {
  userId: string;
  tokenHash: string;
  purpose: "setup" | "reset";
}): Promise<{ expiresAt: Date }> {
  const expiresAt = new Date(Date.now() + SETUP_LINK_TTL_MS);
  await getDb().transaction(async (tx) => {
    await tx
      .update(setupTokens)
      .set({ usedAt: sql`now()` })
      .where(
        and(eq(setupTokens.userId, opts.userId), isNull(setupTokens.usedAt)),
      );
    await tx.insert(setupTokens).values({ ...opts, expiresAt });
  });
  return { expiresAt };
}

export async function findValidSetupToken(tokenHash: string) {
  const [row] = await getDb()
    .select({
      id: setupTokens.id,
      userId: setupTokens.userId,
      purpose: setupTokens.purpose,
      expiresAt: setupTokens.expiresAt,
      email: people.email,
      name: people.name,
      status: users.status,
    })
    .from(setupTokens)
    .innerJoin(users, eq(users.id, setupTokens.userId))
    .innerJoin(people, eq(people.id, users.personId))
    .where(
      and(
        eq(setupTokens.tokenHash, tokenHash),
        isNull(setupTokens.usedAt),
        gt(setupTokens.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return row && row.status !== "disabled" ? row : null;
}

/**
 * Consumes a setup link atomically (a second concurrent use finds it already used),
 * sets the password, activates a pending account and signs out other sessions.
 */
export async function consumeSetupToken(
  tokenHash: string,
  passwordHash: string,
) {
  return getDb().transaction(async (tx) => {
    const [token] = await tx
      .update(setupTokens)
      .set({ usedAt: sql`now()` })
      .where(
        and(
          eq(setupTokens.tokenHash, tokenHash),
          isNull(setupTokens.usedAt),
          gt(setupTokens.expiresAt, new Date()),
        ),
      )
      .returning({ userId: setupTokens.userId, purpose: setupTokens.purpose });
    if (!token) return null;
    const [user] = await tx
      .update(users)
      .set({
        passwordHash,
        status: sql`case when ${users.status} = 'pending' then 'active'::account_status else ${users.status} end`,
        failedLoginCount: 0,
        lockedUntil: null,
      })
      .where(eq(users.id, token.userId))
      .returning({
        id: users.id,
        personId: users.personId,
        status: users.status,
      });
    const [person] = await tx
      .select({ name: people.name })
      .from(people)
      .where(eq(people.id, user.personId));
    await tx.delete(sessions).where(eq(sessions.userId, token.userId));
    await recordAudit(tx, {
      actor: { id: user.id, label: person.name },
      action: "account.password_set",
      entityType: "account",
      entityId: user.id,
      summary: `${person.name} set their password via a ${token.purpose} link`,
    });
    return user.status === "active" ? { id: user.id } : null;
  });
}

// ─── Super admin bootstrap (7.2) ────────────────────────────────────────

export async function superAdminExists(): Promise<boolean> {
  const [{ n }] = await getDb()
    .select({ n: count() })
    .from(users)
    .where(eq(users.role, "super_admin"));
  return n > 0;
}

/** First boot only: creates the super admin, a person in the directory, from env vars. */
export async function bootstrapSuperAdmin(
  person: { name: string; email: string },
  passwordHash: string,
): Promise<boolean> {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(4242001)`);
    const [{ n }] = await tx
      .select({ n: count() })
      .from(users)
      .where(eq(users.role, "super_admin"));
    if (n > 0) return false;
    const personId = await upsertPersonInTx(tx, person);
    const [user] = await tx
      .insert(users)
      .values({
        personId,
        passwordHash,
        status: "active",
        role: "super_admin",
      })
      .returning({ id: users.id });
    await recordAudit(tx, {
      actor: null,
      action: "account.bootstrap",
      entityType: "account",
      entityId: user.id,
      summary: `Super admin ${person.name} <${person.email}> created on first boot`,
    });
    return true;
  });
}

export async function findSuperAdmin() {
  const [row] = await getDb()
    .select({
      id: users.id,
      email: people.email,
      name: people.name,
    })
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .where(eq(users.role, "super_admin"))
    .orderBy(users.createdAt)
    .limit(1);
  return row ?? null;
}
