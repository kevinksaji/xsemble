import "server-only";

import type { ExtractTablesWithRelations } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type {
  PgDatabase,
  PgQueryResultHKT,
  PgTransaction,
} from "drizzle-orm/pg-core";
import { Pool } from "pg";

import * as schema from "@/db/schema";
import { env } from "@/env";

type Schema = typeof schema;
export type Db = PgDatabase<PgQueryResultHKT, Schema>;
export type Tx = PgTransaction<
  PgQueryResultHKT,
  Schema,
  ExtractTablesWithRelations<Schema>
>;

const globalForDb = globalThis as unknown as {
  xsembleDb?: Db;
  xsemblePool?: Pool;
};

function create(): Db {
  const pool = new Pool({
    connectionString: env.DATABASE_URL,
    max: env.DATABASE_POOL_MAX,
  });
  globalForDb.xsemblePool = pool;
  return drizzle(pool, { schema }) as unknown as Db;
}

/** The process-wide Drizzle instance (survives dev HMR). Repositories are its only callers. */
export function getDb(): Db {
  globalForDb.xsembleDb ??= create();
  return globalForDb.xsembleDb;
}

/** Test seam: point repositories at an in-process PGlite database. */
export function setDbForTests(db: Db): void {
  globalForDb.xsembleDb = db;
}

export async function closeDb(): Promise<void> {
  await globalForDb.xsemblePool?.end();
  globalForDb.xsembleDb = undefined;
  globalForDb.xsemblePool = undefined;
}
