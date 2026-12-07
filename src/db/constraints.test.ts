import path from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { deadlineAtFromDate } from "@/lib/domain/deadline";

const FIELDS =
  '[{"id":"f_1","name":"Metric","type":"text","required":false,"options":[]}]';

describe("database constraints (0012, 0013)", () => {
  const client = new PGlite();

  const PERSON = "00000000-0000-0000-0000-000000000001";
  const USER = "00000000-0000-0000-0000-0000000000a1";
  const GROUP = "00000000-0000-0000-0000-0000000000b1";
  const TEMPLATE = "00000000-0000-0000-0000-0000000000c1";
  const REQUEST = "00000000-0000-0000-0000-0000000000d1";
  const SUBMISSION = "00000000-0000-0000-0000-0000000000e1";
  const OTHER = "00000000-0000-0000-0000-000000000002";

  beforeAll(async () => {
    await migrate(drizzle(client), {
      migrationsFolder: path.resolve(import.meta.dirname, "../../drizzle"),
    });
  });

  afterAll(() => client.close());

  beforeEach(async () => {
    await client.exec(`
      TRUNCATE people, users, sessions, setup_tokens, login_attempts, groups, group_members,
        templates, collation_requests, submissions, submission_approvers, remarks, remark_reads,
        audit_events CASCADE;
      INSERT INTO people (id, name, email) VALUES
        ('${PERSON}', 'Officer', 'officer@x.sg'),
        ('${OTHER}', 'Approver', 'approver@x.sg');
      INSERT INTO users (id, person_id, status, password_hash)
        VALUES ('${USER}', '${PERSON}', 'active', 'hash');
      INSERT INTO groups (id, name) VALUES ('${GROUP}', 'PMCs');
      INSERT INTO group_members (group_id, person_id) VALUES ('${GROUP}', '${PERSON}');
      INSERT INTO templates (id, name, fields) VALUES ('${TEMPLATE}', 'T', '${FIELDS}');
      INSERT INTO collation_requests (id, ref, name, template_name, fields, approval_levels, deadline_date)
        VALUES ('${REQUEST}', 'req_1', 'R', 'T', '${FIELDS}', '[{"name":"Head"}]', '2026-12-12');
      INSERT INTO submissions (id, request_id, officer_person_id)
        VALUES ('${SUBMISSION}', '${REQUEST}', '${PERSON}');
      INSERT INTO submission_approvers (submission_id, level, person_id)
        VALUES ('${SUBMISSION}', 0, '${PERSON}');
    `);
  });

  async function refused(statement: string, constraint: string) {
    await expect(client.exec(statement)).rejects.toThrow(constraint);
  }

  it.each([
    ["an unknown role", `UPDATE users SET role = 'admin'`, "user_role"],
    [
      "a negative failed sign-in count",
      `UPDATE users SET failed_login_count = -1`,
      "users_failed_login_count_ck",
    ],
    ["a blank person name", `UPDATE people SET name = '  '`, "people_name_ck"],
    ["a blank email", `UPDATE people SET email = ''`, "people_email_ck"],
    ["a blank group name", `UPDATE groups SET name = ' '`, "groups_name_ck"],
    [
      "a negative member position",
      `UPDATE group_members SET position = -1`,
      "group_members_position_ck",
    ],
    [
      "a blank template name",
      `UPDATE templates SET name = ''`,
      "templates_name_ck",
    ],
    [
      "template fields that are not a list",
      `UPDATE templates SET fields = '{}'`,
      "templates_fields_ck",
    ],
    [
      "a template revision below 1",
      `UPDATE templates SET revision = 0`,
      "templates_revision_ck",
    ],
    [
      "a blank request name",
      `UPDATE collation_requests SET name = ''`,
      "collation_requests_name_ck",
    ],
    [
      "a blank request ref",
      `UPDATE collation_requests SET ref = ' '`,
      "collation_requests_ref_ck",
    ],
    [
      "request fields that are not a list",
      `UPDATE collation_requests SET fields = '{}'`,
      "collation_requests_fields_ck",
    ],
    [
      "approval levels that are not a list",
      `UPDATE collation_requests SET approval_levels = '"Head"'`,
      "collation_requests_approval_levels_ck",
    ],
    [
      "a template with no fields (1.2)",
      `UPDATE templates SET fields = '[]'`,
      "templates_fields_ck",
    ],
    [
      "a request with no fields",
      `UPDATE collation_requests SET fields = '[]'`,
      "collation_requests_fields_ck",
    ],
    [
      "a request with no approval levels (2.1)",
      `UPDATE collation_requests SET approval_levels = '[]'`,
      "collation_requests_approval_levels_ck",
    ],
    [
      "a request with more than 10 approval levels (2.1)",
      `UPDATE collation_requests SET approval_levels = (SELECT jsonb_agg(jsonb_build_object('name', 'L' || i)) FROM generate_series(1, 11) i)`,
      "collation_requests_approval_levels_ck",
    ],
    [
      "an active account with no password",
      `UPDATE users SET password_hash = NULL`,
      "users_password_ck",
    ],
    [
      "a pending account that already has a password",
      `UPDATE users SET status = 'pending'`,
      "users_password_ck",
    ],
    [
      "a second super admin (7.2)",
      `UPDATE users SET role = 'super_admin';
       INSERT INTO users (person_id, status, role) VALUES ('${OTHER}', 'pending', 'super_admin')`,
      "users_one_super_admin_uq",
    ],
    [
      "an email without an @",
      `UPDATE people SET email = 'officer.x.sg'`,
      "people_email_ck",
    ],
    [
      "an email with a space",
      `UPDATE people SET email = 'off icer@x.sg'`,
      "people_email_ck",
    ],
    [
      "two unused setup links for one account",
      `INSERT INTO setup_tokens (token_hash, user_id, purpose, expires_at) VALUES
         ('a', '${USER}', 'reset', now() + interval '1 day'),
         ('b', '${USER}', 'reset', now() + interval '1 day')`,
      "setup_tokens_one_open_uq",
    ],
    [
      "a setup link that expires before it was issued",
      `INSERT INTO setup_tokens (token_hash, user_id, purpose, expires_at) VALUES ('a', '${USER}', 'reset', now() - interval '1 day')`,
      "setup_tokens_expiry_ck",
    ],
    [
      "a setup link used before it was issued",
      `INSERT INTO setup_tokens (token_hash, user_id, purpose, expires_at, used_at) VALUES ('a', '${USER}', 'reset', now() + interval '1 day', now() - interval '1 day')`,
      "setup_tokens_used_ck",
    ],
    [
      "a session that expires before it began",
      `INSERT INTO sessions (id, user_id, expires_at) VALUES ('s', '${USER}', now() - interval '1 hour')`,
      "sessions_expiry_ck",
    ],
    [
      "a sign-in attempt from something that is not an IP address",
      `INSERT INTO login_attempts (ip) VALUES ('ip:203.0.113.9')`,
      "inet",
    ],
    [
      "the same approver at two levels of one chain (3.4)",
      `INSERT INTO submission_approvers (submission_id, level, person_id) VALUES ('${SUBMISSION}', 1, '${PERSON}')`,
      "submission_approvers_person_uq",
    ],
    [
      "two approvers at one level",
      `INSERT INTO submission_approvers (submission_id, level, person_id) VALUES ('${SUBMISSION}', 0, '${OTHER}')`,
      "submission_approvers_pk",
    ],
    [
      "a worksheet in review that was never submitted",
      `UPDATE submissions SET status = 'in_review', current_level = 0`,
      "submissions_submitted_ck",
    ],
    [
      "a submission round with no submission time",
      `UPDATE submissions SET review_round = 1`,
      "submissions_submitted_ck",
    ],
    [
      "a submission time with no submission round",
      `UPDATE submissions SET last_submitted_at = now()`,
      "submissions_submitted_ck",
    ],
    [
      "a remark edited before it was written",
      `INSERT INTO remarks (submission_id, author_user_id, body, turn, edited_at) VALUES ('${SUBMISSION}', '${USER}', 'Hi', 0, now() - interval '1 day')`,
      "remarks_times_ck",
    ],
    [
      "audit details that are not an object",
      `INSERT INTO audit_events (actor_label, action, entity_type, entity_id, summary, details) VALUES ('System', 'x.y', 'request', '${REQUEST}', 'x', '[]')`,
      "audit_events_details_ck",
    ],
    [
      "an audit event with no entity id",
      `INSERT INTO audit_events (actor_label, action, entity_type, summary) VALUES ('System', 'x.y', 'request', 'x')`,
      "entity_id",
    ],
    [
      "a draft held at a level",
      `UPDATE submissions SET current_level = 0`,
      "submissions_current_level_ck",
    ],
    [
      "a worksheet in review with no level",
      `UPDATE submissions SET status = 'in_review', review_round = 1, last_submitted_at = now()`,
      "submissions_current_level_ck",
    ],
    [
      "a returned worksheet with no level to resume at (4.3)",
      `UPDATE submissions SET status = 'returned', review_round = 1, last_submitted_at = now()`,
      "submissions_current_level_ck",
    ],
    [
      "a negative level",
      `UPDATE submissions SET status = 'in_review', current_level = -1, review_round = 1, last_submitted_at = now()`,
      "submissions_current_level_ck",
    ],
    [
      "a negative revision",
      `UPDATE submissions SET revision = -1`,
      "submissions_counters_ck",
    ],
    [
      "a negative review round",
      `UPDATE submissions SET review_round = -1`,
      "submissions_counters_ck",
    ],
    [
      "values that are not an object",
      `UPDATE submissions SET values = '[]'`,
      "submissions_values_ck",
    ],
    [
      "a remark from a negative turn",
      `INSERT INTO remarks (submission_id, author_user_id, body, turn) VALUES ('${SUBMISSION}', '${USER}', 'Hi', -1)`,
      "remarks_turn_ck",
    ],
    [
      "a negative turn",
      `UPDATE submissions SET turn = -1`,
      "submissions_counters_ck",
    ],
    [
      "a negative chain level",
      `UPDATE submission_approvers SET level = -1`,
      "submission_approvers_level_ck",
    ],
    [
      "a blank remark",
      `INSERT INTO remarks (submission_id, author_user_id, body, turn) VALUES ('${SUBMISSION}', '${USER}', ' ', 0)`,
      "remarks_body_ck",
    ],
    [
      "an unknown audit entity type",
      `INSERT INTO audit_events (actor_label, action, entity_type, entity_id, summary) VALUES ('System', 'x.y', 'nothing', '${REQUEST}', 'x')`,
      "audit_entity",
    ],
    [
      "the same person twice in a group",
      `INSERT INTO group_members (group_id, person_id) VALUES ('${GROUP}', '${PERSON}')`,
      "group_members_pk",
    ],
    [
      "two read markers for one user on one worksheet",
      `INSERT INTO remark_reads (submission_id, user_id, read_turn) VALUES ('${SUBMISSION}', '${USER}', 0), ('${SUBMISSION}', '${USER}', 0)`,
      "remark_reads_pk",
    ],
    [
      "deleting an account that wrote a remark (accounts are never deleted, 7.2)",
      `INSERT INTO remarks (submission_id, author_user_id, body, turn) VALUES ('${SUBMISSION}', '${USER}', 'Hi', 0);
       DELETE FROM users WHERE id = '${USER}'`,
      "remarks_author_user_id_users_id_fk",
    ],
    [
      "writing deadline_at, which Postgres works out",
      `UPDATE collation_requests SET deadline_at = now()`,
      "deadline_at",
    ],
  ])("refuses %s", async (_, statement, constraint) => {
    await refused(statement, constraint);
  });

  it("accepts the states the review cycle uses", async () => {
    for (const statement of [
      // 5.1 — a filled-in draft can be auto-approved without ever being submitted.
      `UPDATE submissions SET status = 'auto_approved'`,
      `UPDATE submissions SET status = 'not_submitted'`,
      `UPDATE submissions SET status = 'in_review', current_level = 0, review_round = 1, last_submitted_at = now()`,
      `UPDATE submissions SET status = 'returned', current_level = 0`,
      `UPDATE submissions SET status = 'in_review', review_round = 2`,
      `UPDATE submissions SET status = 'approved', current_level = NULL`,
    ])
      await client.exec(statement);
  });

  it("works out deadline_at from deadline_date, the same as the app (2.1)", async () => {
    for (const date of ["2026-12-12", "2027-01-01", "2028-02-29"]) {
      await client.exec(
        `UPDATE collation_requests SET deadline_date = '${date}'`,
      );
      const { rows } = await client.query<{ deadline_at: Date }>(
        `SELECT deadline_at FROM collation_requests`,
      );
      expect(rows[0].deadline_at.toISOString()).toBe(
        deadlineAtFromDate(date).toISOString(),
      );
    }
  });

  it("keeps one open setup link per account, and any number of used ones", async () => {
    await client.exec(`
      INSERT INTO setup_tokens (token_hash, user_id, purpose, expires_at, used_at) VALUES
        ('a', '${USER}', 'setup', now() + interval '1 day', now()),
        ('b', '${USER}', 'reset', now() + interval '1 day', now()),
        ('c', '${USER}', 'reset', now() + interval '1 day', NULL)`);
  });

  it("sets updated_at on every UPDATE, even one written by hand", async () => {
    await client.exec(
      `UPDATE templates SET updated_at = '2000-01-01T00:00:00Z'`,
    );
    const { rows } = await client.query<{ updated_at: Date }>(
      `SELECT updated_at FROM templates`,
    );
    expect(rows[0].updated_at.getFullYear()).toBeGreaterThan(2000);
  });
});
