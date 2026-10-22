"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { env } from "@/env";
import { type ActionResult, fail, ok, zodFail } from "@/lib/action-result";
import { actorOf, requireSuperAdmin } from "@/lib/auth/dal";
import { generateToken, hashToken } from "@/lib/auth/tokens";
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

export async function createAccountAction(
  input: unknown,
): Promise<ActionResult<SetupLink>> {
  const admin = await requireSuperAdmin();
  const parsed = accountFormSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const data = parsed.data;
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
  if (!created.ok) return fail(created.reason, { email: created.reason });
  const link = await issueLink(
    created.userId,
    created.email,
    "setup",
    admin.id,
  );
  revalidatePath("/admin/accounts");
  return ok(link);
}

const userIdSchema = z.object({ userId: z.uuid() });

export async function issueResetLinkAction(
  input: unknown,
): Promise<ActionResult<SetupLink>> {
  const admin = await requireSuperAdmin();
  const parsed = userIdSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const account = await findAccount(parsed.data.userId);
  if (!account) return fail("Account not found");
  if (account.isSuperAdmin)
    return fail("Reset the super admin with `npm run admin:reset-password`");
  if (account.status === "disabled") return fail("Re-enable the account first");
  const purpose = account.status === "pending" ? "setup" : "reset";
  const link = await issueLink(account.id, account.email, purpose, admin.id);
  await auditResetLink(actorOf(admin), account.id, account.email, purpose);
  revalidatePath("/admin/accounts");
  return ok(link);
}

export async function setDisabledAction(input: unknown): Promise<ActionResult> {
  const admin = await requireSuperAdmin();
  const parsed = userIdSchema
    .extend({ disabled: z.boolean() })
    .safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const account = await findAccount(parsed.data.userId);
  if (!account) return fail("Account not found");
  if (account.isSuperAdmin)
    return fail("The super admin account can't be disabled");
  await setAccountDisabled(actorOf(admin), account.id, parsed.data.disabled);
  revalidatePath("/admin/accounts");
  return ok();
}

export async function setPmoAction(input: unknown): Promise<ActionResult> {
  const admin = await requireSuperAdmin();
  const parsed = userIdSchema.extend({ isPmo: z.boolean() }).safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const account = await findAccount(parsed.data.userId);
  if (!account) return fail("Account not found");
  if (account.isSuperAdmin)
    return fail("The super admin is a separate role from PMO");
  await setAccountPmo(actorOf(admin), account.id, parsed.data.isPmo);
  revalidatePath("/admin/accounts");
  return ok();
}
