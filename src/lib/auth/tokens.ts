import { createHash, randomBytes } from "node:crypto";

/** 256-bit random token, URL-safe. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Tokens are stored hashed so a database leak doesn't hand out live sessions or setup links. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const REF_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";

/** Short external id for requests, e.g. `req_7k2m9q`. */
export function generateRequestRef(): string {
  const bytes = randomBytes(6);
  let out = "req_";
  for (const b of bytes) out += REF_ALPHABET[b % REF_ALPHABET.length];
  return out;
}
