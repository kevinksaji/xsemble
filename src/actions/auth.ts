"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser, homePathFor } from "@/lib/auth/dal";
import {
  burnPasswordCheck,
  hashPassword,
  verifyPassword,
} from "@/lib/auth/password";
import {
  newPasswordFormSchema,
  passwordSchema,
} from "@/lib/auth/password-policy";
import {
  currentSessionTokenHash,
  endSession,
  startSession,
} from "@/lib/auth/session";
import { hashToken } from "@/lib/auth/tokens";
import { audit } from "@/repositories/audit";
import {
  consumeSetupToken,
  countRecentFailures,
  deleteSessionsForUser,
  findUserForLogin,
  getPasswordHash,
  recordLoginAttempt,
  registerFailedLogin,
  registerSuccessfulLogin,
  updatePassword,
} from "@/repositories/auth";

export type FormState =
  { error?: string; fieldErrors?: Record<string, string> } | undefined;

// 7.1 — logins are rate-limited, with lockout after repeated failures.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES_PER_IP = 20;
const MAX_FAILURES_PER_ACCOUNT = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const GENERIC_LOGIN_ERROR = "Incorrect email or password.";

async function clientIp(): Promise<string> {
  const h = await headers();
  return (
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    "unknown"
  );
}

const loginSchema = z.object({
  email: z.string().trim().min(1, "Enter your email").max(254),
  password: z.string().min(1, "Enter your password").max(256),
});

export async function loginAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password } = parsed.data;

  const ipKey = `ip:${await clientIp()}`;
  if (
    (await countRecentFailures(ipKey, new Date(Date.now() - WINDOW_MS))) >=
    MAX_FAILURES_PER_IP
  )
    return { error: "Too many sign-in attempts. Try again in 15 minutes." };

  const user = await findUserForLogin(email);
  if (!user || !user.passwordHash) {
    await burnPasswordCheck(password);
    await recordLoginAttempt(ipKey, false);
    return { error: GENERIC_LOGIN_ERROR };
  }
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    await recordLoginAttempt(ipKey, false);
    return {
      error:
        "This account is temporarily locked after repeated failed attempts. Try again later.",
    };
  }
  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid || user.status !== "active") {
    await recordLoginAttempt(ipKey, false);
    if (!valid) {
      const { locked } = await registerFailedLogin(
        user.id,
        user.name,
        MAX_FAILURES_PER_ACCOUNT,
        LOCKOUT_MS,
      );
      await audit({
        actor: null,
        action: "account.login_failed",
        entityType: "account",
        entityId: user.id,
        summary: `Failed sign-in for ${user.email}`,
      });
      if (locked)
        return {
          error:
            "Too many failed attempts. This account is locked for 15 minutes.",
        };
    }
    return { error: GENERIC_LOGIN_ERROR };
  }

  await registerSuccessfulLogin(user.id);
  await recordLoginAttempt(ipKey, true);
  await startSession(user.id);
  await audit({
    actor: { id: user.id, label: user.name },
    action: "account.login",
    entityType: "account",
    entityId: user.id,
    summary: `${user.name} signed in`,
  });
  redirect(await homePathFor(user));
}

export async function logoutAction(): Promise<void> {
  const user = await getCurrentUser();
  await endSession();
  if (user)
    await audit({
      actor: { id: user.id, label: user.name },
      action: "account.logout",
      entityType: "account",
      entityId: user.id,
      summary: `${user.name} signed out`,
    });
  redirect("/login");
}

const changePasswordSchema = z
  .object({
    current: z.string().min(1, "Enter your current password"),
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "Passwords don't match",
  })
  .refine((v) => v.password !== v.current, {
    path: ["password"],
    message: "Choose a different password",
  });

export async function changePasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return {
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((i) => [String(i.path[0]), i.message]),
      ),
    };
  const current = await getPasswordHash(user.id);
  if (!current || !(await verifyPassword(current, parsed.data.current)))
    return { fieldErrors: { current: "That isn't your current password" } };
  await updatePassword(
    user.id,
    await hashPassword(parsed.data.password),
    user.name,
  );
  // Sign out other sessions after a password change.
  await deleteSessionsForUser(
    user.id,
    (await currentSessionTokenHash()) ?? undefined,
  );
  redirect(await homePathFor(user));
}

export async function completeSetupAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = z.string().min(20).max(200).safeParse(formData.get("token"));
  if (!token.success) return { error: "This link is invalid." };
  const parsed = newPasswordFormSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success)
    return {
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((i) => [String(i.path[0]), i.message]),
      ),
    };
  const user = await consumeSetupToken(
    hashToken(token.data),
    await hashPassword(parsed.data.password),
  );
  if (!user)
    return {
      error:
        "This link has expired or was already used. Ask your administrator for a new one.",
    };
  // Whoever is signed in on this browser is not the person who just set a password: end that
  // session so /login shows the form instead of bouncing back to the previous user.
  await endSession();
  redirect("/login?setup=done");
}
