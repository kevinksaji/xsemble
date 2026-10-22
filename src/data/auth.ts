import "server-only";

import { z } from "zod";

import { hashToken } from "@/lib/auth/tokens";
import { findValidSetupToken } from "@/repositories/auth";

/** Public: validates a one-time setup/reset link without consuming it. */
export async function getSetupLinkQuery(token: string) {
  const parsed = z.string().min(20).max(200).safeParse(token);
  if (!parsed.success) return null;
  const row = await findValidSetupToken(hashToken(parsed.data));
  return row
    ? {
        email: row.email,
        name: row.name,
        purpose: row.purpose,
        expiresAt: row.expiresAt,
      }
    : null;
}
