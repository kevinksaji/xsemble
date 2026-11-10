import "server-only";

import { env } from "@/env";
import { hashPassword } from "@/lib/auth/password";
import { runScheduledJobs } from "@/lib/jobs/scheduled";
import { logger } from "@/lib/logger";
import { bootstrapSuperAdmin, superAdminExists } from "@/repositories/auth";

const globalForJobs = globalThis as unknown as {
  xsembleSweep?: ReturnType<typeof setInterval>;
};

/** 7.2 — create the super admin from env vars on first boot (never hardcoded). */
async function ensureSuperAdmin(): Promise<void> {
  const email = env.SUPER_ADMIN_EMAIL;
  const password = env.SUPER_ADMIN_PASSWORD;
  if (await superAdminExists()) return;
  if (!email || !password) {
    logger.warn(
      "No super admin yet. Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD (and SUPER_ADMIN_NAME) and restart.",
    );
    return;
  }
  const name = env.SUPER_ADMIN_NAME ?? "Super admin";
  if (await bootstrapSuperAdmin({ name, email }, await hashPassword(password)))
    logger.info({ email }, "Created the super admin");
}

async function sweep(): Promise<void> {
  try {
    await runScheduledJobs();
  } catch (err) {
    logger.error({ err, job: "deadlines" }, "Deadline sweep failed");
  }
}

/**
 * Epic 5 — run the scheduled jobs inside the app process every DEADLINE_SWEEP_INTERVAL_SECONDS.
 * For local development and Docker Compose. On Kubernetes set the interval to 0: the Kubernetes
 * CronJob runs the same jobs once per schedule, however many app replicas there are.
 */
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
  } catch (err) {
    logger.error({ err }, "Bootstrap failed. Has `npm run migrate` been run?");
    return;
  }
  startDeadlineSweep();
}
