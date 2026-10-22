import "server-only";

import { env } from "@/env";
import { hashPassword } from "@/lib/auth/password";
import {
  bootstrapSuperAdmin,
  pruneLoginAttempts,
  superAdminExists,
} from "@/repositories/auth";
import { processDueDeadlines } from "@/repositories/deadlines";

const globalForJobs = globalThis as unknown as {
  xsembleSweep?: ReturnType<typeof setInterval>;
};

/** 7.2 — create the super admin from env vars on first boot (never hardcoded). */
async function ensureSuperAdmin(): Promise<void> {
  const email = env.SUPER_ADMIN_EMAIL;
  const password = env.SUPER_ADMIN_PASSWORD;
  if (await superAdminExists()) return;
  if (!email || !password) {
    console.warn(
      "[xsemble] No super admin yet. Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD (and SUPER_ADMIN_NAME) and restart.",
    );
    return;
  }
  const name = env.SUPER_ADMIN_NAME ?? "Super admin";
  if (await bootstrapSuperAdmin({ name, email }, await hashPassword(password)))
    console.info(`[xsemble] Created super admin ${name} <${email}>.`);
}

/** One pass of the deadline job; throws on failure. Also called by the Vercel Cron route. */
export async function runDeadlineSweep() {
  const r = await processDueDeadlines();
  if (r.requests > 0)
    console.info(
      `[xsemble] Deadline sweep closed ${r.requests} request(s): ${r.autoApproved} auto-approved, ${r.notSubmitted} not submitted.`,
    );
  await pruneLoginAttempts(new Date(Date.now() - 24 * 60 * 60 * 1000));
  return r;
}

async function sweep(): Promise<void> {
  try {
    await runDeadlineSweep();
  } catch (e) {
    console.error("[xsemble] Deadline sweep failed", e);
  }
}

/** Epic 5 — run the auto-approve sweep inside the app process (disable with interval 0 and use the CLI job). */
function startDeadlineSweep(): void {
  const seconds = env.DEADLINE_SWEEP_INTERVAL_SECONDS;
  if (seconds <= 0 || globalForJobs.xsembleSweep) return;
  void sweep();
  globalForJobs.xsembleSweep = setInterval(() => void sweep(), seconds * 1000);
  globalForJobs.xsembleSweep.unref?.();
}

export async function bootstrap(): Promise<void> {
  try {
    await ensureSuperAdmin();
  } catch (e) {
    console.error(
      "[xsemble] Bootstrap failed — has `npm run migrate` been run?",
      e,
    );
    return;
  }
  startDeadlineSweep();
}
