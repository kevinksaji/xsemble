import "server-only";

import { cookies } from "next/headers";

import { env } from "@/env";
import {
  deleteSession,
  findSessionUser,
  insertSession,
  type SessionUser,
} from "@/repositories/auth";

import { SESSION_COOKIE_NAME as SESSION_COOKIE } from "./cookie-name";
import { generateToken, hashToken } from "./tokens";

/** Fixed lifetime; users sign in again after this. */
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const secureCookies =
  env.NODE_ENV === "production" && env.APP_URL.startsWith("https://");

/**
 * Creates a server-side session and sets the httpOnly cookie. Call from Server Actions only.
 * Any session this browser already holds is deleted first, so a login never leaves the previous
 * session token alive.
 */
export async function startSession(userId: string): Promise<void> {
  const jar = await cookies();
  const previous = jar.get(SESSION_COOKIE)?.value;
  if (previous) await deleteSession(hashToken(previous));
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await insertSession(hashToken(token), userId, expiresAt);
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: secureCookies,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(hashToken(token));
  jar.delete(SESSION_COOKIE);
}

export async function currentSessionTokenHash(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? hashToken(token) : null;
}

export async function readSessionUser(): Promise<SessionUser | null> {
  const tokenHash = await currentSessionTokenHash();
  return tokenHash ? findSessionUser(tokenHash) : null;
}
