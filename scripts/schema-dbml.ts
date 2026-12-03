/**
 * Writes the database schema as DBML (docs/schema.dbml), generated from src/db/schema.ts so it
 * never drifts. Open it with a DBML preview extension to see the ER diagram. Re-run after every
 * schema change: `npm run schema:dbml`.
 */
import { pgGenerate } from "drizzle-dbml-generator";

import * as schema from "@/db/schema";

pgGenerate({ schema, out: "docs/schema.dbml", relational: false });
console.info("Wrote docs/schema.dbml");
