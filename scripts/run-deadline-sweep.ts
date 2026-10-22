/**
 * Runs the deadline auto-approve sweep once (Epic 5). Use from a scheduler (e.g. a Kubernetes
 * CronJob) when DEADLINE_SWEEP_INTERVAL_SECONDS=0 disables the in-app interval.
 */
import "dotenv/config";

import { closeDb } from "@/lib/db";
import { processDueDeadlines } from "@/repositories/deadlines";

processDueDeadlines()
  .then((r) =>
    console.info(
      `Closed ${r.requests} request(s): ${r.autoApproved} auto-approved, ${r.notSubmitted} not submitted.`,
    ),
  )
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
