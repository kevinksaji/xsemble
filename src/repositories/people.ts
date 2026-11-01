import "server-only";

import { and, asc, eq, ilike, ne, or, sql } from "drizzle-orm";

import { people, users } from "@/db/schema";
import { getDb, type Tx } from "@/lib/db";

export type PersonSummary = {
  id: string;
  name: string;
  email: string;
  department: string | null;
};

export async function searchPeople(
  q: string,
  limit = 20,
): Promise<PersonSummary[]> {
  const term = `%${q.trim()}%`;
  return getDb()
    .select({
      id: people.id,
      name: people.name,
      email: people.email,
      department: people.department,
    })
    .from(people)
    .where(
      q.trim()
        ? or(ilike(people.name, term), ilike(people.email, term))
        : undefined,
    )
    .orderBy(asc(sql`lower(${people.name})`))
    .limit(limit);
}

/**
 * 3.4 — who an officer can choose as their Approving Officer: anyone with an active account (an AO
 * reviews in the app), other than the officer themselves.
 */
export async function searchApprovers(
  q: string,
  exceptPersonId: string,
  limit = 15,
): Promise<PersonSummary[]> {
  const term = `%${q.trim()}%`;
  return getDb()
    .select({
      id: people.id,
      name: people.name,
      email: people.email,
      department: people.department,
    })
    .from(people)
    .innerJoin(users, eq(users.personId, people.id))
    .where(
      and(
        eq(users.status, "active"),
        ne(people.id, exceptPersonId),
        q.trim()
          ? or(ilike(people.name, term), ilike(people.email, term))
          : undefined,
      ),
    )
    .orderBy(asc(sql`lower(${people.name})`))
    .limit(limit);
}

/**
 * 2.3 — the people directory is seeded and updated from group uploads. A person is
 * identified by email (case-insensitive): an existing one keeps their name and gains a department
 * if they had none; a new one is created.
 */
export async function upsertPersonInTx(
  tx: Tx,
  input: { name: string; email: string; department?: string | null },
): Promise<string> {
  const email = input.email.trim();
  const department = input.department?.trim() || null;
  const [existing] = await tx
    .select({ id: people.id, department: people.department })
    .from(people)
    .where(eq(sql`lower(${people.email})`, email.toLowerCase()))
    .limit(1);
  if (existing) {
    if (department && !existing.department)
      await tx
        .update(people)
        .set({ department })
        .where(eq(people.id, existing.id));
    return existing.id;
  }
  const [created] = await tx
    .insert(people)
    .values({ name: input.name.trim(), email, department })
    .returning({ id: people.id });
  return created.id;
}
