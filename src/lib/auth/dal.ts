import "server-only";

import { forbidden, redirect } from "next/navigation";
import { cache } from "react";

import type { SessionUser } from "@/repositories/auth";
import { navCounts } from "@/repositories/submissions";

import { homeFor } from "./nav";
import { readSessionUser } from "./session";

export type CurrentUser = SessionUser;

/**
 * Data Access Layer. Roles (7.1): PMO is a global flag; super admin is a separate
 * role; Officer and approver come from request assignments (via `personId`), so one person can be both.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> =>
  readSessionUser(),
);

/** For pages: redirects to /login when signed out. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requirePmo(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "pmo") forbidden();
  return user;
}

export async function requireSuperAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "super_admin") forbidden();
  return user;
}

/** Where a person lands: it depends on their role and on what they are assigned. */
export async function homePathFor(user: CurrentUser): Promise<string> {
  return homeFor(user, await navCounts(user.personId));
}

export function actorOf(user: CurrentUser) {
  return { id: user.id, label: user.name };
}
