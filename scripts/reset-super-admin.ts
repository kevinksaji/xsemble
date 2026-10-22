/**
 * 7.3 — recover a lost super admin password. Prints a one-time reset link (72 h);
 * no password is generated or printed. Run on the server with access to DATABASE_URL.
 */
import "dotenv/config";

import { env } from "@/env";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { closeDb } from "@/lib/db";
import { audit } from "@/repositories/audit";
import { findSuperAdmin, issueSetupToken } from "@/repositories/auth";

async function main() {
  const admin = await findSuperAdmin();
  if (!admin) {
    console.error(
      "No super admin exists yet. Set SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD and start the app.",
    );
    process.exitCode = 1;
    return;
  }
  const token = generateToken();
  const { expiresAt } = await issueSetupToken({
    userId: admin.id,
    tokenHash: hashToken(token),
    purpose: "reset",
    createdById: null,
  });
  await audit({
    actor: null,
    action: "account.reset_link",
    entityType: "account",
    entityId: admin.id,
    summary: `Issued a CLI reset link for super admin ${admin.email}`,
  });
  console.info(
    `Reset link for ${admin.email} (valid until ${expiresAt.toISOString()}):`,
  );
  console.info(`${env.APP_URL.replace(/\/$/, "")}/setup/${token}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
