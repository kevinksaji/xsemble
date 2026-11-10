import { sql } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { problemResponse } from "@/lib/errors/problem";
import { failure } from "@/lib/errors/result";
import { logger } from "@/lib/logger";

/** Readiness probe: this pod can serve requests, which needs the database. */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getDb().execute(sql`select 1`);
    return Response.json({ status: "ok" });
  } catch (err) {
    logger.warn({ err, route: "health.ready" }, "Database not reachable");
    return problemResponse(failure("unavailable"));
  }
}
