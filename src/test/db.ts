import path from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

import * as schema from "@/db/schema";
import { type Db, setDbForTests } from "@/lib/db";

/**
 * Spins up an in-process Postgres (PGlite), applies the real migrations from `drizzle/`,
 * and points every repository at it. No Docker needed.
 */
export async function createTestDb(): Promise<{
  db: Db;
  close: () => Promise<void>;
}> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, {
    migrationsFolder: path.resolve(import.meta.dirname, "../../drizzle"),
  });
  setDbForTests(db as unknown as Db);
  return { db: db as unknown as Db, close: () => client.close() };
}
