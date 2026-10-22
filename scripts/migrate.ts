/**
 * Applies pending SQL migrations from ./drizzle to DATABASE_URL.
 * Kept dependency-light (no app imports) so it runs in the Docker tools image and CI.
 */
import "dotenv/config";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    const target = new URL(url);
    console.info(
      `Migrating ${target.hostname}:${target.port || 5432}${target.pathname} …`,
    );
    await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
    console.info("Migrations applied.");
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
