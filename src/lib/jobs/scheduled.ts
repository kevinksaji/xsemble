import "server-only";

import { logger } from "@/lib/logger";
import { pruneLoginAttempts } from "@/repositories/auth";
import {
  processDueDeadlines,
  type SweepResult,
} from "@/repositories/deadlines";

/** Sign-in attempts older than this no longer count towards any limit (7.1), so they are removed. */
const LOGIN_ATTEMPT_RETENTION_MS = 24 * 60 * 60 * 1000;

/**
 * Epic 5 — one pass of the scheduled work: close every request past its deadline (auto-approve,
 * mark not submitted), then prune old sign-in attempts. Throws on failure.
 *
 * Runs from the Kubernetes CronJob (`npm run jobs:deadlines`; manifest in the infra repo) and, in local
 * development, from the in-app interval in `src/lib/bootstrap.ts`. It is safe to run from several
 * places at once: `processDueDeadlines` claims each request with `FOR UPDATE SKIP LOCKED`.
 */
export async function runScheduledJobs(): Promise<SweepResult> {
  const result = await processDueDeadlines();
  logger[result.requests > 0 ? "info" : "debug"](
    { job: "deadlines", ...result },
    "Deadline sweep finished",
  );
  await pruneLoginAttempts(new Date(Date.now() - LOGIN_ATTEMPT_RETENTION_MS));
  return result;
}
