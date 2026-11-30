import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../drizzle");

/** The migrations folder as it stood at `lastIdx`, so a database can be built at that point. */
async function migrationsUpTo(lastIdx: number): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "xsemble-migrations-"));
  await cp(MIGRATIONS, dir, { recursive: true });
  const journalPath = path.join(dir, "meta/_journal.json");
  const journal = JSON.parse(await readFile(journalPath, "utf8")) as {
    entries: { idx: number }[];
  };
  journal.entries = journal.entries.filter((e) => e.idx <= lastIdx);
  await writeFile(journalPath, JSON.stringify(journal));
  return dir;
}

/**
 * 0010 / 0011 — single Approving Officers become level 0 of an approval chain, and the old
 * statuses map onto the review cycle's. Built at 0009 with one worksheet in every old state.
 */
describe("migrating to approval chains (0010, 0011)", () => {
  const client = new PGlite();
  const db = drizzle(client);
  let oldFolder: string;

  beforeAll(async () => {
    oldFolder = await migrationsUpTo(9);
    await migrate(db, { migrationsFolder: oldFolder });
    await client.exec(`
      INSERT INTO people (id, name, email) VALUES
        ('00000000-0000-0000-0000-000000000001', 'Officer', 'officer@x.sg'),
        ('00000000-0000-0000-0000-000000000002', 'Approver', 'approver@x.sg');
      INSERT INTO users (id, person_id, status) VALUES
        ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000002', 'active');
    `);
  });

  afterAll(async () => {
    await client.close();
    await rm(oldFolder, { recursive: true, force: true });
  });

  it("keeps every worksheet's approver, decision and turn, in the new statuses", async () => {
    await client.exec(`
      INSERT INTO collation_requests (id, ref, name, template_name, template_version, fields, deadline_date, deadline_at)
        VALUES ('00000000-0000-0000-0000-0000000000c1', 'req_old', 'Old', 'T', 1, '[]', '2099-12-31', '2099-12-31T15:59:59Z');
    `);
    const statuses = [
      "draft",
      "submitted",
      "returned",
      "resubmitted",
      "approved",
      "auto_approved",
      "not_submitted",
    ];
    for (const [i, status] of statuses.entries()) {
      await client.exec(`
        INSERT INTO people (id, name, email) VALUES
          ('00000000-0000-0000-0000-00000000010${i}', 'O${i}', 'o${i}@x.sg');
        INSERT INTO submissions (id, request_id, officer_person_id, approver_person_id, status,
          first_submitted_at, decided_at, decided_by_id, status_changed_at)
        VALUES ('00000000-0000-0000-0000-00000000020${i}', '00000000-0000-0000-0000-0000000000c1',
          '00000000-0000-0000-0000-00000000010${i}',
          ${status === "draft" || status === "not_submitted" ? "NULL" : "'00000000-0000-0000-0000-000000000002'"},
          '${status}',
          ${status === "draft" || status === "not_submitted" ? "NULL" : "'2026-11-01T00:00:00Z'"},
          ${status === "approved" || status === "auto_approved" ? "'2026-11-02T00:00:00Z'" : "NULL"},
          ${status === "approved" ? "'00000000-0000-0000-0000-0000000000a2'" : "NULL"},
          '2026-11-03T00:00:00Z');
      `);
    }

    await migrate(db, { migrationsFolder: MIGRATIONS });

    const { rows } = await client.query<{
      status: string;
      current_level: number | null;
      review_round: number;
      turn_started_at: Date;
      level: number | null;
      approved_at: Date | null;
    }>(`
      SELECT s.status, s.current_level, s.review_round, s.turn_started_at, a.level, a.approved_at
      FROM submissions s LEFT JOIN submission_approvers a ON a.submission_id = s.id
      ORDER BY s.id`);
    expect(
      rows.map((r) => [
        r.status,
        r.current_level,
        r.review_round,
        r.level,
        r.approved_at !== null,
      ]),
    ).toEqual([
      ["draft", null, 0, null, false],
      ["in_review", 0, 1, 0, false],
      ["returned", 0, 1, 0, false],
      ["in_review", 0, 2, 0, false],
      ["approved", null, 1, 0, true],
      ["auto_approved", null, 1, 0, false],
      ["not_submitted", null, 0, null, false],
    ]);
    expect(rows[0].turn_started_at.toISOString()).toBe(
      "2026-11-03T00:00:00.000Z",
    );

    const { rows: requests } = await client.query<{
      approval_levels: unknown;
    }>(`SELECT approval_levels FROM collation_requests`);
    expect(requests).toEqual([
      { approval_levels: [{ name: "Approving Officer" }] },
    ]);
  });
});
