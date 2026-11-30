/**
 * The whole database, described in TypeScript with Drizzle ORM.
 *
 * This file is the source of truth for the schema. `npm run drizzle:generate` compares it with
 * the last snapshot in `drizzle/meta/` and writes a SQL migration for the difference; `npm run
 * migrate` applies those migrations. Repositories (`src/repositories/`) import these tables to
 * build type-safe queries.
 *
 * Reading a column definition: `text("display_name")` is the column's name in Postgres
 * (snake_case); the object key it sits under (`displayName`) is its name in TypeScript.
 * Chained calls add rules: `.notNull()` → NOT NULL, `.default(x)` → DEFAULT x,
 * `.references(...)` → a foreign key. Calls starting with `$` (`$type`, `$onUpdate`) exist only
 * in TypeScript/Drizzle and never reach the database.
 *
 * Reading a foreign key's `onDelete` — what happens to this row when the row it points at is deleted:
 *   - "cascade"  → this row is deleted too (it can't exist without its parent).
 *   - "set null" → this column becomes null (keep the row, forget who/what it pointed at).
 *   - "restrict" → the delete is refused while this row still points at it.
 *
 * The second argument to `pgTable` (`(t) => [...]`) lists indexes. `uniqueIndex` also enforces
 * uniqueness; indexing `lower(column)` makes lookups and uniqueness case-insensitive.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import type { ApprovalLevel } from "@/lib/domain/approval-levels";
import type { TemplateField } from "@/lib/domain/fields";
import { SUBMISSION_STATUSES } from "@/lib/domain/review";
import type { WorksheetValues } from "@/lib/domain/worksheet";

// ─── Shared columns ─────────────────────────────────────────────────────────────
// Every table builds its id / timestamps from these so they're identical everywhere.
// All timestamps are `timestamptz` (withTimezone): Postgres stores an exact instant (UTC), which
// matters because deadlines are defined in SGT.

/** Primary key: a random UUID that Postgres generates on insert (`gen_random_uuid()`). */
const id = () => uuid("id").primaryKey().defaultRandom();

/** When the row was inserted. Postgres fills it in (`DEFAULT now()`). */
const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/**
 * When the row last changed. Postgres fills it in on insert; on every Drizzle `.update()`,
 * Drizzle adds `updated_at = now()` so the database clock is used both times. There is no
 * database trigger — an UPDATE written by hand (psql, raw SQL) won't bump it.
 */
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => sql`now()`);

// ─── People & accounts (7.2) ────────────────────────────────────────────
//
//   people ──1:0..1── users ──1:n── sessions
//                        └───1:n── setup_tokens
//
// A *person* is anyone the app knows about (officers, approvers, PMO). A *user* is a person who
// can sign in. Officers can be put in groups and given worksheets before they have an account.

/**
 * The app's own people directory, filled from group members (2.3) and new accounts (7.2). A
 * person is identified by their email.
 */
export const people = pgTable(
  "people",
  {
    id: id(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    department: text("department"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Fast case-insensitive search by name (person pickers).
    index("people_name_idx").on(sql`lower(${t.name})`),
    // One person per email, ignoring case: "Sarah@x.sg" and "sarah@x.sg" are the same person.
    uniqueIndex("people_email_uq").on(sql`lower(${t.email})`),
  ],
);

/**
 * An account's lifecycle: `pending` (created, password not set yet — waiting on its setup link),
 * `active` (can sign in), `disabled` (switched off by an admin).
 * A pgEnum is a real Postgres type, so the database rejects any other value.
 */
export const accountStatus = pgEnum("account_status", [
  "pending",
  "active",
  "disabled",
]);

/**
 * Sign-in accounts. Roles are flags, not a table. PMO and super admin are separate roles: the
 * super admin can't be given the PMO flag (7.2). Officer and approver aren't stored here at all; they
 * come from each worksheet's assignments.
 */
export const users = pgTable(
  "users",
  {
    id: id(),
    /** Every account is a person in the directory; their email is the sign-in and their name the display name. */
    personId: uuid("person_id")
      .notNull()
      // A person with an account can't be deleted out from under it.
      .references(() => people.id, { onDelete: "restrict" }),
    /** Null until the user sets a password via their setup link. Never the raw password. */
    passwordHash: text("password_hash"),
    status: accountStatus("status").notNull().default("pending"),
    /** Manages accounts (admin pages). */
    isSuperAdmin: boolean("is_super_admin").notNull().default(false),
    /** Can build templates, manage groups and launch requests. */
    isPmo: boolean("is_pmo").notNull().default(false),
    // Per-account lockout: consecutive wrong passwords, and when the lock lifts.
    failedLoginCount: integer("failed_login_count").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  // At most one account per person.
  (t) => [uniqueIndex("users_person_uq").on(t.personId)],
);

/**
 * Signed-in sessions (12 hours each, see `src/lib/auth/session.ts`). Deleting a row signs that
 * browser out; deleting a user deletes all their sessions (cascade).
 */
export const sessions = pgTable(
  "sessions",
  {
    /** sha256(token) — the raw token only ever lives in the httpOnly cookie. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/** `setup`: first-time link for a new account. `reset`: a password-reset link issued by an admin. */
export const setupTokenPurpose = pgEnum("setup_token_purpose", [
  "setup",
  "reset",
]);

/** One-time setup / reset links, valid for 72 hours (7.2). */
export const setupTokens = pgTable(
  "setup_tokens",
  {
    id: id(),
    /** Hash of the token in the link — like sessions, the raw token is never stored. */
    tokenHash: text("token_hash").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: setupTokenPurpose("purpose").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Set when the link is used, so it can't be used twice. */
    usedAt: timestamp("used_at", { withTimezone: true }),
    /** The admin who issued the link (null if they were later deleted). */
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("setup_tokens_hash_uq").on(t.tokenHash),
    index("setup_tokens_user_idx").on(t.userId),
  ],
);

/**
 * Sliding-window sign-in throttle per IP address (key `ip:<addr>`): sign-in counts the failures
 * for a key in the last few minutes and refuses when there are too many. One row per attempt;
 * rows older than a day are pruned by the scheduled jobs (`runScheduledJobs` in
 * `src/lib/jobs/scheduled.ts`). Per-account lockout lives on `users`.
 */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: id(),
    key: text("key").notNull(),
    succeeded: boolean("succeeded").notNull(),
    createdAt: createdAt(),
  },
  // Covers "attempts for this key since time X" in a single index lookup.
  (t) => [index("login_attempts_key_idx").on(t.key, t.createdAt)],
);

// ─── Groups (2.3) ──────────────────────────────────────────────────────────────
//
//   groups ──1:n── group_members ──n:1── people
//
// A group is a reusable list of officers. A request is sent to one group, and every member the
// PMO leaves ticked gets a worksheet; more members can be added until the deadline (2.1).

export const groups = pgTable(
  "groups",
  {
    id: id(),
    name: text("name").notNull(),
    description: text("description"),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  // Group names are unique, ignoring case.
  (t) => [uniqueIndex("groups_name_uq").on(sql`lower(${t.name})`)],
);

/**
 * A member is an officer (PMC). Each officer chooses their own project and approvers on
 * their worksheet, so a group is just its people, each listed once.
 */
export const groupMembers = pgTable(
  "group_members",
  {
    id: id(),
    groupId: uuid("group_id")
      .notNull()
      // Deleting a group removes its memberships (not the people).
      .references(() => groups.id, { onDelete: "cascade" }),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    /** Display order within the group (the order of the uploaded list). */
    position: integer("position").notNull().default(0),
  },
  (t) => [
    // A person appears in a group at most once.
    uniqueIndex("group_members_person_uq").on(t.groupId, t.personId),
    index("group_members_group_idx").on(t.groupId),
  ],
);

// ─── Templates (Epic 1) ────────────────────────────────────────────────────────

/**
 * A reusable worksheet design: a named list of fields (columns). Fields are stored as one JSON
 * array rather than a table of their own, because they're always read and saved together.
 */
export const templates = pgTable(
  "templates",
  {
    id: id(),
    name: text("name").notNull(),
    /** The columns, in order. `$type` only tells TypeScript the JSON's shape — Postgres doesn't check it. */
    fields: jsonb("fields").$type<TemplateField[]>().notNull(),
    /**
     * Goes up by 1 on every save. A save names the version it started from and is refused if
     * someone else saved in between (optimistic locking, see `updateTemplate`).
     */
    version: integer("version").notNull().default(1),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    updatedById: uuid("updated_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  // Template names are unique, ignoring case.
  (t) => [uniqueIndex("templates_name_uq").on(sql`lower(${t.name})`)],
);

// ─── Collation requests & submissions (Epics 2–5) ──────────────────────────────
//
//   templates ─┐                                    ┌── submission_approvers (the chain)
//              ├─► collation_requests ──1:n── submissions ──┼── remarks
//   groups ────┘                                    └── remark_reads
//
// A collation request is one launch of a template to a group, with its approval levels. Each
// officer gets one submission (shown in the UI as their "worksheet"), approved level by level
// by the approvers the officer chose.

export const collationRequests = pgTable(
  "collation_requests",
  {
    id: id(),
    /** Short external id shown in the UI, e.g. req_7k2m9q. */
    ref: text("ref").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    /** The template it was launched from; null if that template was later deleted. */
    templateId: uuid("template_id").references(() => templates.id, {
      onDelete: "set null",
    }),
    /** 2.1 — a request goes to one group; null if that group was later deleted. */
    groupId: uuid("group_id").references(() => groups.id, {
      onDelete: "set null",
    }),
    // Snapshot of the template at launch, so the request never changes when the template does.
    templateName: text("template_name").notNull(),
    templateVersion: integer("template_version").notNull(),
    /** 1.5 — frozen copy of the template fields at launch. */
    fields: jsonb("fields").$type<TemplateField[]>().notNull(),
    /** 2.1 — the approval levels, in order (Head, DD, Director …), frozen at launch. */
    approvalLevels: jsonb("approval_levels").$type<ApprovalLevel[]>().notNull(),
    /** The calendar day the PMO picked, as "YYYY-MM-DD" (`mode: "string"` — no JS Date, no timezone shifts). */
    deadlineDate: date("deadline_date", { mode: "string" }).notNull(),
    /** 23:59 SGT on deadline_date. */
    deadlineAt: timestamp("deadline_at", { withTimezone: true }).notNull(),
    /** Set when the deadline sweep has processed this request. */
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("collation_requests_ref_uq").on(t.ref),
    // Lets the deadline sweep find "past deadline, not yet closed" requests quickly.
    index("collation_requests_deadline_idx").on(t.deadlineAt),
    index("collation_requests_template_idx").on(t.templateId),
  ],
);

/**
 * Where a worksheet is in its review cycle. The values come from `SUBMISSION_STATUSES` in
 * `src/lib/domain/review.ts`, which also holds the transitions, so code and database share one
 * list:
 *   draft → in_review (level 0 → 1 → … ) → approved
 *                     ↘ returned → in_review at the level that returned it …
 *   At the deadline, the sweep (`atDeadline`) makes anything in review, or still with the officer
 *   but filled in, `auto_approved`; a worksheet left empty becomes `not_submitted` (Epic 5).
 */
export const submissionStatus = pgEnum(
  "submission_status",
  SUBMISSION_STATUSES,
);

/**
 * 2.1 — one worksheet per officer per request. The officer sets its project and picks an
 * approver per level before submitting (3.4); until then the project is empty and the chain
 * (`submission_approvers`) incomplete.
 */
export const submissions = pgTable(
  "submissions",
  {
    id: id(),
    /** Deleting a request deletes its worksheets (and, through them, their remarks). */
    requestId: uuid("request_id")
      .notNull()
      .references(() => collationRequests.id, { onDelete: "cascade" }),
    /** The officer (PMC) who fills this worksheet in. */
    officerPersonId: uuid("officer_person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    project: text("project"),
    /** The officer's department, copied from their person record when the worksheet is created. */
    department: text("department"),
    status: submissionStatus("status").notNull().default("draft"),
    /** The worksheet's single set of values, keyed by template field id (3.2). */
    values: jsonb("values")
      .$type<WorksheetValues>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    /**
     * Bumped on every change (autosave, submit, decision, deadline sweep). A save or submit
     * names the revision it started from and is refused if it changed since, so a stale tab
     * can't overwrite newer work.
     */
    revision: integer("revision").notNull().default(0),
    /** In review: the level deciding. Returned: the level it resumes at (4.3). Otherwise null. */
    currentLevel: integer("current_level"),
    /** Times submitted; above 1 means resubmitted. */
    reviewRound: integer("review_round").notNull().default(0),
    /**
     * When the worksheet last changed hands (submit, a level's approval, return, the deadline).
     * Remarks written after this belong to the current turn and are not yet shared (3.3).
     */
    turnStartedAt: timestamp("turn_started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    /** 4.2 — the last edit of the values, by the officer or the approver whose turn it was. */
    valuesEditedAt: timestamp("values_edited_at", { withTimezone: true }),
    valuesEditedById: uuid("values_edited_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    firstSubmittedAt: timestamp("first_submitted_at", { withTimezone: true }),
    lastSubmittedAt: timestamp("last_submitted_at", { withTimezone: true }),
    // The final approval: when, and by whom. `decidedById` is null for auto-approval.
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedById: uuid("decided_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // 2.1 — in one request each officer has exactly one worksheet.
    uniqueIndex("submissions_officer_uq").on(t.requestId, t.officerPersonId),
    // One index per way worksheets are listed: by request (PMO), by officer (inbox). Approvers
    // find theirs through `submission_approvers`.
    index("submissions_request_idx").on(t.requestId),
    index("submissions_officer_idx").on(t.officerPersonId),
  ],
);

/**
 * 3.4 / 4.4 — a worksheet's approval chain: the approver the officer chose for each of the
 * request's levels, and when each approved. Approvals stay when a later level returns the
 * worksheet, since resubmitting resumes at that level (4.3).
 */
export const submissionApprovers = pgTable(
  "submission_approvers",
  {
    id: id(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    /** Position in the request's `approval_levels`. */
    level: integer("level").notNull(),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvedById: uuid("approved_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (t) => [
    uniqueIndex("submission_approvers_level_uq").on(t.submissionId, t.level),
    index("submission_approvers_person_idx").on(t.personId),
  ],
);

/** The comment thread on a worksheet, between the officer and their approvers (3.3). */
export const remarks = pgTable(
  "remarks",
  {
    id: id(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    /** Soft delete: the row stays (for history) but is hidden once this is set. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  // Lists a worksheet's remarks in order in one index scan.
  (t) => [index("remarks_submission_idx").on(t.submissionId, t.createdAt)],
);

/**
 * 3.5 — "new remark" indicator: when each user last looked at a submission's remarks.
 * Remarks newer than `lastReadAt` count as unread. One row per (submission, user) — that pair
 * identifies the row, so the table has no `id` of its own.
 */
export const remarkReads = pgTable(
  "remark_reads",
  {
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lastReadAt: timestamp("last_read_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("remark_reads_uq").on(t.submissionId, t.userId)],
);

// ─── Audit history (7.4) ────────────────────────────────────────────────

/**
 * An append-only log of every workflow and account change (who did what, to what, when).
 * Rows are never updated, so there's no `updatedAt`.
 */
export const auditEvents = pgTable(
  "audit_events",
  {
    id: id(),
    /** Null for system actions (auto-approve). */
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** The actor's name at the time ("System" for the sweep) — still readable if the user is deleted. */
    actorLabel: text("actor_label").notNull(),
    /** What happened, e.g. a request launched or a worksheet approved. */
    action: text("action").notNull(),
    // What it happened to: a type plus that row's id. Text, not a foreign key, so it can point at
    // any table and outlive the row.
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    /** One human-readable sentence for the audit page. */
    summary: text("summary").notNull(),
    /** Optional extra data about the event, as JSON. */
    details: jsonb("details").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [
    // Newest-first listing on the audit page.
    index("audit_events_created_idx").on(t.createdAt),
    // "History of this one thing."
    index("audit_events_entity_idx").on(t.entityType, t.entityId),
  ],
);
