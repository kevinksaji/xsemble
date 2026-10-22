import "server-only";

import { type Algorithm, hash, verify } from "@node-rs/argon2";

// 7.1 — argon2id, OWASP-recommended minimum parameters.
const ARGON2_OPTIONS = {
  algorithm: 2 as Algorithm, // Argon2id (const enum can't be referenced under isolatedModules)
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

// Verified against when the username doesn't exist, so response timing doesn't reveal it.
let dummyHash: Promise<string> | undefined;
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hashPassword("xsemble-timing-equaliser-not-a-real-password");
  await verifyPassword(await dummyHash, password);
}
