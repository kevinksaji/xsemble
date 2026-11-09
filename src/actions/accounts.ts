"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { env } from "@/env";
import { actorOf, requireSuperAdmin } from "@/lib/auth/dal";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { defineAction } from "@/lib/define-action";
import { failure, ok } from "@/lib/errors/result";
import { accountFormSchema } from "@/lib/schemas/accounts";
import {
  auditResetLink,
  createAccount,
  findAccount,
  setAccountDisabled,
  setAccountPmo,
} from "@/repositories/accounts";
import { issueSetupToken } from "@/repositories/auth";

export type SetupLink = { url: string; expiresAt: Date; email: string };

/** One-time setup link (72 h) — no passwords are generated or shared (7.2). */
async function issueLink(
  userId: string,
  email: string,
  purpose: "setup" | "reset",
  createdById: string,
): Promise<SetupLink> {
  const token = generateToken();
  const { expiresAt } = await issueSetupToken({
    userId,
    tokenHash: hashToken(token),
    purpose,
    createdById,
  });
  return {
    url: `${env.APP_URL.replace(/\/$/, "")}/setup/${token}`,
    expiresAt,
    email,
  };
}

/** 7.2 — create an account, or activate one for a person already in the directory. */
export const createAccountAction = defineAction(
  {
    name: "accounts.create",
    auth: requireSuperAdmin,
    input: accountFormSchema,
  },
  async (data, { user: admin }) => {
    const created = await createAccount(actorOf(admin), {
      ...(data.personId
        ? { personId: data.personId }
        : {
            person: {
              name: data.name,
              email: data.email,
              department: data.department || null,
            },
          }),
      isPmo: data.isPmo,
    });
    if (!created.ok) return created;
    const link = await issueLink(
      created.userId,
      created.email,
      "setup",
      admin.id,
    );
    revalidatePath("/admin/accounts");
    return ok(link);
  },
);

const userIdSchema = z.object({ userId: z.uuid() });

/** 7.2 — a new one-time link: setup for a pending account, reset for an active one. */
export const issueResetLinkAction = defineAction(
  {
    name: "accounts.reset_link",
    auth: requireSuperAdmin,
    input: userIdSchema,
  },
  async ({ userId }, { user: admin }) => {
    const account = await findAccount(userId);
    if (!account) return failure("not_found");
    if (account.isSuperAdmin) return failure("super_admin_reset_on_server");
    if (account.status === "disabled") return failure("account_disabled");
    const purpose = account.status === "pending" ? "setup" : "reset";
    const link = await issueLink(account.id, account.email, purpose, admin.id);
    await auditResetLink(actorOf(admin), account.id, account.email, purpose);
    revalidatePath("/admin/accounts");
    return ok(link);
  },
);

/** 7.2 — disable or re-enable an account. */
export const setDisabledAction = defineAction(
  {
    name: "accounts.set_disabled",
    auth: requireSuperAdmin,
    input: userIdSchema.extend({ disabled: z.boolean() }),
  },
  async ({ userId, disabled }, { user: admin }) => {
    const account = await findAccount(userId);
    if (!account) return failure("not_found");
    if (account.isSuperAdmin) return failure("super_admin_cannot_disable");
    await setAccountDisabled(actorOf(admin), account.id, disabled);
    revalidatePath("/admin/accounts");
    return ok();
  },
);

/** 7.2 — grant or remove the PMO flag. */
export const setPmoAction = defineAction(
  {
    name: "accounts.set_pmo",
    auth: requireSuperAdmin,
    input: userIdSchema.extend({ isPmo: z.boolean() }),
  },
  async ({ userId, isPmo }, { user: admin }) => {
    const account = await findAccount(userId);
    if (!account) return failure("not_found");
    if (account.isSuperAdmin) return failure("super_admin_not_pmo");
    await setAccountPmo(actorOf(admin), account.id, isPmo);
    revalidatePath("/admin/accounts");
    return ok();
  },
);
