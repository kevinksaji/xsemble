import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../drizzle");

/** A copy of the migrations folder ending at `lastIdx`. */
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
  let newFolder: string;

  beforeAll(async () => {
    oldFolder = await migrationsUpTo(9);
    newFolder = await migrationsUpTo(11);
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
    await rm(newFolder, { recursive: true, force: true });
  });

  it("keeps every worksheet's approver, decision and turn, in the new statuses", async () => {
    await client.exec(`
      INSERT INTO collation_requests (id, ref, name, template_name, template_version, fields, deadline_date, deadline_at)
        VALUES ('00000000-0000-0000-0000-0000000000c1', 'req_old', 'Old', 'T', 1, '[{"id":"f_1","name":"Metric","type":"text","required":false,"options":[]}]', '2099-12-31', '2099-12-31T15:59:59Z');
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

    await migrate(db, { migrationsFolder: newFolder });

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

/** Built at 0011 with one row of each problem. */
describe("migrating to database constraints (0012)", () => {
  const client = new PGlite();
  const db = drizzle(client);
  let oldFolder: string;
  let newFolder: string;

  beforeAll(async () => {
    oldFolder = await migrationsUpTo(11);
    newFolder = await migrationsUpTo(12);
    await migrate(db, { migrationsFolder: oldFolder });
  });

  afterAll(async () => {
    await client.close();
    await rm(oldFolder, { recursive: true, force: true });
    await rm(newFolder, { recursive: true, force: true });
  });

  it("cleans up rows the constraints would refuse, and drops what is no longer used", async () => {
    const statuses: [string, string, string][] = [
      // status, current_level, decided_at
      ["draft", "2", "NULL"],
      ["returned", "NULL", "NULL"],
      ["in_review", "1", "NULL"],
      ["approved", "NULL", "NULL"],
      ["auto_approved", "0", "'2026-11-02T00:00:00Z'"],
    ];
    await client.exec(`
      INSERT INTO collation_requests (id, ref, name, template_name, template_version, fields, approval_levels, deadline_date, deadline_at)
        VALUES ('00000000-0000-0000-0000-0000000000c1', 'req_old', 'Old', 'T', 3, '[{"id":"f_1","name":"Metric","type":"text","required":false,"options":[]}]', '[{"name":"Head"}]', '2026-12-12', '2026-12-12T00:00:00Z');
    `);
    for (const [i, [status, level, decidedAt]] of statuses.entries())
      await client.exec(`
        INSERT INTO people (id, name, email) VALUES
          ('00000000-0000-0000-0000-00000000010${i}', 'O${i}', 'o${i}@x.sg');
        INSERT INTO submissions (id, request_id, officer_person_id, status, current_level, decided_at, updated_at)
        VALUES ('00000000-0000-0000-0000-00000000020${i}', '00000000-0000-0000-0000-0000000000c1',
          '00000000-0000-0000-0000-00000000010${i}', '${status}', ${level}, ${decidedAt},
          '2026-11-05T00:00:00Z');
      `);

    await migrate(db, { migrationsFolder: newFolder });

    const { rows } = await client.query<{
      status: string;
      current_level: number | null;
      decided_at: Date | null;
    }>(`SELECT status, current_level, decided_at FROM submissions ORDER BY id`);
    expect(
      rows.map((r) => [
        r.status,
        r.current_level,
        r.decided_at?.toISOString() ?? null,
      ]),
    ).toEqual([
      ["draft", null, null],
      ["returned", 0, null],
      ["in_review", 1, null],
      ["approved", null, "2026-11-05T00:00:00.000Z"],
      ["auto_approved", null, "2026-11-02T00:00:00.000Z"],
    ]);

    const { rows: requests } = await client.query<{ deadline_at: Date }>(
      `SELECT deadline_at FROM collation_requests`,
    );
    expect(requests[0].deadline_at.toISOString()).toBe(
      "2026-12-12T15:59:59.999Z",
    );

    const { rows: columns } = await client.query<{ column: string }>(`
      SELECT table_name || '.' || column_name AS column FROM information_schema.columns
      WHERE (table_name, column_name) IN (
        ('collation_requests', 'template_version'), ('templates', 'version'),
        ('templates', 'revision'), ('group_members', 'id'),
        ('submission_approvers', 'approved_by_id'), ('submissions', 'decided_by_id'),
        ('submissions', 'first_submitted_at'))`);
    expect(columns.map((c) => c.column)).toEqual(["templates.revision"]);
  });
});

/** Built at 0012 with one row of each problem. */
describe("migrating to integrity rules and normalisation (0013)", () => {
  const client = new PGlite();
  const db = drizzle(client);
  let oldFolder: string;
  let newFolder: string;

  beforeAll(async () => {
    oldFolder = await migrationsUpTo(12);
    newFolder = await migrationsUpTo(13);
    await migrate(db, { migrationsFolder: oldFolder });
  });

  afterAll(async () => {
    await client.close();
    await rm(oldFolder, { recursive: true, force: true });
    await rm(newFolder, { recursive: true, force: true });
  });

  it("cleans up rows the constraints would refuse", async () => {
    const field =
      '[{"id":"f_1","name":"M","type":"text","required":false,"options":[]}]';
    await client.exec(`
      INSERT INTO people (id, name, email) VALUES
        ('00000000-0000-0000-0000-000000000001', 'A', 'a@x.sg'),
        ('00000000-0000-0000-0000-000000000002', 'B', 'b@x.sg');
      INSERT INTO users (id, person_id, status, password_hash) VALUES
        ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000001', 'active', NULL),
        ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000002', 'pending', 'hash');
      INSERT INTO setup_tokens (token_hash, user_id, purpose, expires_at, created_at) VALUES
        ('old', '00000000-0000-0000-0000-0000000000a1', 'setup', now() + interval '1 day', now() - interval '1 hour'),
        ('new', '00000000-0000-0000-0000-0000000000a1', 'reset', now() + interval '1 day', now());
      INSERT INTO login_attempts (key, succeeded) VALUES ('ip:1', true), ('ip:1', false);
      INSERT INTO collation_requests (id, ref, name, template_name, fields, approval_levels, deadline_date)
        VALUES ('00000000-0000-0000-0000-0000000000c1', 'req_1', 'R', 'T', '${field}', '[{"name":"Head"}]', '2026-12-12');
      INSERT INTO submissions (id, request_id, officer_person_id, status, current_level, review_round, last_submitted_at, turn_started_at)
      VALUES
        ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c1',
          '00000000-0000-0000-0000-000000000001', 'in_review', 0, 0, NULL, '2026-11-01T00:00:00Z'),
        ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000c1',
          '00000000-0000-0000-0000-000000000002', 'draft', NULL, 0, '2026-11-02T00:00:00Z', '2026-11-02T00:00:00Z');
    `);

    await migrate(db, { migrationsFolder: newFolder });

    const { rows: users } = await client.query<{ status: string }>(
      `SELECT status FROM users ORDER BY id`,
    );
    expect(users.map((u) => u.status)).toEqual(["pending", "active"]);

    const { rows: tokens } = await client.query<{ token_hash: string }>(
      `SELECT token_hash FROM setup_tokens WHERE used_at IS NULL`,
    );
    expect(tokens).toEqual([{ token_hash: "new" }]);

    const { rows: attempts } = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM login_attempts`,
    );
    expect(attempts).toEqual([{ n: 1 }]);

    const { rows: subs } = await client.query<{
      review_round: number;
      last_submitted_at: Date | null;
    }>(`SELECT review_round, last_submitted_at FROM submissions ORDER BY id`);
    expect(
      subs.map((r) => [r.review_round, r.last_submitted_at?.toISOString()]),
    ).toEqual([
      [1, "2026-11-01T00:00:00.000Z"],
      [1, "2026-11-02T00:00:00.000Z"],
    ]);
  });
});

/** Built at 0013: flags become roles, remark timestamps become turns. */
describe("migrating to roles and turns (0014)", () => {
  const client = new PGlite();
  const db = drizzle(client);
  let oldFolder: string;

  beforeAll(async () => {
    oldFolder = await migrationsUpTo(13);
    await migrate(db, { migrationsFolder: oldFolder });
  });

  afterAll(async () => {
    await client.close();
    await rm(oldFolder, { recursive: true, force: true });
  });

  it("maps flags to roles and keeps who has seen which remarks", async () => {
    const field =
      '[{"id":"f_1","name":"M","type":"text","required":false,"options":[]}]';
    await client.exec(`
      INSERT INTO people (id, name, email) VALUES
        ('00000000-0000-0000-0000-000000000001', 'Admin', 'admin@x.sg'),
        ('00000000-0000-0000-0000-000000000002', 'Pat', 'pat@x.sg'),
        ('00000000-0000-0000-0000-000000000003', 'Officer', 'officer@x.sg');
      INSERT INTO users (id, person_id, status, password_hash, is_super_admin, is_pmo) VALUES
        ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000001', 'active', 'h', true, false),
        ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000002', 'active', 'h', false, true),
        ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000003', 'active', 'h', false, false);
      INSERT INTO login_attempts (key) VALUES ('ip:203.0.113.9');
      INSERT INTO collation_requests (id, ref, name, template_name, fields, approval_levels, deadline_date)
        VALUES ('00000000-0000-0000-0000-0000000000c1', 'req_1', 'R', 'T', '${field}', '[{"name":"Head"}]', '2026-12-12');
      INSERT INTO submissions (id, request_id, officer_person_id, turn_started_at)
        VALUES ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c1',
          '00000000-0000-0000-0000-000000000003', '2026-11-02T00:00:00Z');
      INSERT INTO remarks (submission_id, author_user_id, body, created_at) VALUES
        ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a3', 'shared', '2026-11-01T00:00:00Z'),
        ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a3', 'private', '2026-11-03T00:00:00Z');
      INSERT INTO remark_reads (submission_id, user_id, last_read_at) VALUES
        ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a1', '2026-11-01T12:00:00Z'),
        ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a2', '2026-11-02T12:00:00Z');
    `);

    await migrate(db, { migrationsFolder: MIGRATIONS });

    const { rows: users } = await client.query<{ role: string }>(
      `SELECT role FROM users ORDER BY id`,
    );
    expect(users.map((u) => u.role)).toEqual(["super_admin", "pmo", "member"]);

    const { rows: remarks } = await client.query<{
      body: string;
      shared: boolean;
    }>(`
      SELECT r.body, r.turn < s.turn AS shared FROM remarks r
      JOIN submissions s ON s.id = r.submission_id ORDER BY r.created_at`);
    expect(remarks).toEqual([
      { body: "shared", shared: true },
      { body: "private", shared: false },
    ]);

    const { rows: reads } = await client.query<{ read_turn: number }>(
      `SELECT read_turn FROM remark_reads ORDER BY user_id`,
    );
    // Read before the hand-over: the shared remark is still unread. Read after: it is read.
    expect(reads.map((r) => r.read_turn)).toEqual([0, 1]);

    const { rows: attempts } = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM login_attempts`,
    );
    expect(attempts).toEqual([{ n: 0 }]);
  });
});
