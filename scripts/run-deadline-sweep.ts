/**
 * Runs the scheduled jobs once (Epic 5): closes requests past their deadline and prunes old
 * sign-in attempts. Production runs this from a Kubernetes CronJob (its
 * manifest is in the infra repo); exits non-zero on failure so the Job is retried and alerted.
 */
import "dotenv/config";

import { closeDb } from "@/lib/db";
import { runScheduledJobs } from "@/lib/jobs/scheduled";
import { logger } from "@/lib/logger";

runScheduledJobs()
  .catch((err: unknown) => {
    logger.error({ err, job: "deadlines" }, "Deadline sweep failed");
    process.exitCode = 1;
  })
  .finally(() => closeDb());
