import "server-only";

import { z } from "zod";

import { requireSuperAdmin } from "@/lib/auth/dal";
import { listAccounts } from "@/repositories/accounts";

export async function listAccountsQuery(q?: string) {
  await requireSuperAdmin();
  const now = Date.now();
  return (await listAccounts(z.string().max(100).optional().parse(q))).map(
    (a) => ({
      ...a,
      isLocked: Boolean(a.lockedUntil && a.lockedUntil.getTime() > now),
    }),
  );
}

export type AccountListRow = Awaited<
  ReturnType<typeof listAccountsQuery>
>[number];
