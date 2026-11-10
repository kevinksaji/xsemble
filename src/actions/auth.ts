"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { env } from "@/env";
import { getCurrentUser, homePathFor, requireUser } from "@/lib/auth/dal";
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
import { clientIpFrom } from "@/lib/client-ip";
import { defineFormAction, noAuth } from "@/lib/define-action";
import { failure } from "@/lib/errors/result";
import { logger } from "@/lib/logger";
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

/**
 * Sign-in, setup link and change password: native forms with `useActionState`, so every action
 * here is a `defineFormAction` that redirects on success and otherwise returns a `FormState`.
 */

// 7.1 — sign-in is rate-limited per client IP, and an account locks after repeated failures.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES_PER_IP = 20;
const MAX_FAILURES_PER_ACCOUNT = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

/**
 * The client's IP from the entries the trusted proxies added to X-Forwarded-For (see
 * `clientIpFrom`). Null when the proxies are not set up as TRUSTED_PROXY_COUNT says: the per-IP
 * limit is then skipped rather than putting every user in one shared bucket, and the account
 * lockout still applies.
 */
async function clientIp(): Promise<string | null> {
  const ip = clientIpFrom(
    (await headers()).get("x-forwarded-for"),
    env.TRUSTED_PROXY_COUNT,
  );
  if (!ip)
    logger.warn(
      { trustedProxies: env.TRUSTED_PROXY_COUNT },
      "No client IP in X-Forwarded-For; check TRUSTED_PROXY_COUNT and the ingress",
    );
  return ip;
}

const loginSchema = z.object({
  email: z.string().trim().min(1, "Enter your email.").max(254),
  password: z.string().min(1, "Enter your password.").max(256),
});

/**
 * 7.1 — an unknown email, a wrong password, a locked account and a disabled one all get the same
 * reply (`sign_in_failed`) after the same work (a password hash is always checked), so the
 * response never reveals whether an account exists or what state it is in.
 */
export const loginAction = defineFormAction(
  { name: "auth.login", auth: noAuth, input: loginSchema, keep: ["email"] },
  async ({ email, password }) => {
    const ip = await clientIp();
    const ipKey = ip && `ip:${ip}`;
    if (
      ipKey &&
      (await countRecentFailures(ipKey, new Date(Date.now() - WINDOW_MS))) >=
        MAX_FAILURES_PER_IP
    )
      return failure("rate_limited");

    const refuse = async () => {
      if (ipKey) await recordLoginAttempt(ipKey, false);
      return failure("sign_in_failed");
    };

    const user = await findUserForLogin(email);
    const locked = (user?.lockedUntil?.getTime() ?? 0) > Date.now();
    if (!user?.passwordHash || locked) {
      await burnPasswordCheck(password);
      return refuse();
    }
    if (!(await verifyPassword(user.passwordHash, password))) {
      await registerFailedLogin(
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
      return refuse();
    }
    if (user.status !== "active") return refuse();

    await registerSuccessfulLogin(user.id);
    if (ipKey) await recordLoginAttempt(ipKey, true);
    await startSession(user.id);
    await audit({
      actor: { id: user.id, label: user.name },
      action: "account.login",
      entityType: "account",
      entityId: user.id,
      summary: `${user.name} signed in`,
    });
    redirect(await homePathFor(user));
  },
);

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
    current: z.string().min(1, "Enter your current password."),
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "The passwords do not match. Enter the same password twice.",
  })
  .refine((v) => v.password !== v.current, {
    path: ["password"],
    message: "Your new password needs to be different from your current one.",
  });

/** 7.1 — change your own password; your other sessions are signed out. */
export const changePasswordAction = defineFormAction(
  {
    name: "auth.change_password",
    auth: requireUser,
    input: changePasswordSchema,
  },
  async ({ current, password }, { user }) => {
    const hash = await getPasswordHash(user.id);
    if (!hash || !(await verifyPassword(hash, current)))
      return failure("current_password_wrong", { field: "current" });
    await updatePassword(user.id, await hashPassword(password), user.name);
    await deleteSessionsForUser(
      user.id,
      (await currentSessionTokenHash()) ?? undefined,
    );
    redirect(await homePathFor(user));
  },
);

const setupSchema = z
  .object({ token: z.string().max(200) })
  .and(newPasswordFormSchema);

/** 7.2 — set a first password from a one-time setup link. */
export const completeSetupAction = defineFormAction(
  { name: "auth.complete_setup", auth: noAuth, input: setupSchema },
  async ({ token, password }) => {
    const user =
      token.length >= 20
        ? await consumeSetupToken(
            hashToken(token),
            await hashPassword(password),
          )
        : null;
    if (!user) return failure("setup_link_invalid");
    // Whoever is signed in on this browser is not the person who just set a password: end that
    // session so /login shows the form instead of bouncing back to the previous user.
    await endSession();
    redirect("/login?setup=done");
  },
);
