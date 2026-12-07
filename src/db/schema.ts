/**
 * The database schema: the source of truth for `npm run drizzle:generate`. The `set_updated_at`
 * trigger and the data clean-ups live only in the migrations (`drizzle/`), since Drizzle cannot
 * describe them. Accounts are disabled, never deleted (7.2).
 */
import { type AnyColumn, sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  inet,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import {
  type ApprovalLevel,
  MAX_APPROVAL_LEVELS,
} from "@/lib/domain/approval-levels";
import { AUDIT_ENTITY_TYPES } from "@/lib/domain/audit";
import type { TemplateField } from "@/lib/domain/fields";
import { SUBMISSION_STATUSES } from "@/lib/domain/review";
import { ROLES } from "@/lib/domain/roles";
import type { WorksheetValues } from "@/lib/domain/worksheet";

const id = () => uuid("id").primaryKey().defaultRandom();

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/** Set on every UPDATE by the `set_updated_at` trigger; code never writes it. */
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

const notBlank = (name: string, column: AnyColumn) =>
  check(name, sql`btrim(${column}) <> ''`);

/** A JSONB array of `min` to `max` items. */
const jsonArray = (
  name: string,
  column: AnyColumn,
  min: number,
  max?: number,
) =>
  check(
    name,
    sql`case when jsonb_typeof(${column}) = 'array' then jsonb_array_length(${column}) >= ${sql.raw(String(min))}${max === undefined ? sql`` : sql` and jsonb_array_length(${column}) <= ${sql.raw(String(max))}`} else false end`,
  );

// ─── People & accounts (7.2) ────────────────────────────────────────────
// A person is anyone the app knows about; a user is a person who can sign in. Officers are put in
// groups and given worksheets before they have an account.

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
    index("people_name_idx").on(sql`lower(${t.name})`),
    uniqueIndex("people_email_uq").on(sql`lower(${t.email})`),
    notBlank("people_name_ck", t.name),
    // Only the shape; Zod checks the email fully.
    check(
      "people_email_ck",
      sql`${t.email} ~ '^[^@[:space:]]+@[^@[:space:]]+$'`,
    ),
  ],
);

/** `pending`: waiting for its setup link. */
export const accountStatus = pgEnum("account_status", [
  "pending",
  "active",
  "disabled",
]);

/** The values are `ROLES` in `src/lib/domain/roles.ts`. */
export const userRole = pgEnum("user_role", ROLES);

export const users = pgTable(
  "users",
  {
    id: id(),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    passwordHash: text("password_hash"),
    status: accountStatus("status").notNull().default("pending"),
    role: userRole("role").notNull().default("member"),
    failedLoginCount: integer("failed_login_count").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("users_person_uq").on(t.personId),
    uniqueIndex("users_one_super_admin_uq")
      .on(t.role)
      .where(sql`${t.role} = 'super_admin'`),
    check(
      "users_password_ck",
      sql`(${t.status} <> 'active' or ${t.passwordHash} is not null) and (${t.status} <> 'pending' or ${t.passwordHash} is null)`,
    ),
    check("users_failed_login_count_ck", sql`${t.failedLoginCount} >= 0`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    /** sha256 of the cookie's token; the raw token is never stored. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("sessions_user_idx").on(t.userId),
    check("sessions_expiry_ck", sql`${t.expiresAt} > ${t.createdAt}`),
  ],
);

export const setupTokenPurpose = pgEnum("setup_token_purpose", [
  "setup",
  "reset",
]);

export const setupTokens = pgTable(
  "setup_tokens",
  {
    id: id(),
    tokenHash: text("token_hash").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: setupTokenPurpose("purpose").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("setup_tokens_hash_uq").on(t.tokenHash),
    // Issuing a link marks the account's earlier ones used.
    uniqueIndex("setup_tokens_one_open_uq")
      .on(t.userId)
      .where(sql`${t.usedAt} is null`),
    index("setup_tokens_user_idx").on(t.userId),
    check("setup_tokens_expiry_ck", sql`${t.expiresAt} > ${t.createdAt}`),
    check("setup_tokens_used_ck", sql`${t.usedAt} >= ${t.createdAt}`),
  ],
);

/** Failed sign-ins per client IP, for the rate limit; successes are audited instead. */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: id(),
    ip: inet("ip").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("login_attempts_ip_idx").on(t.ip, t.createdAt)],
);

// ─── Groups (2.3) ──────────────────────────────────────────────────────────────

export const groups = pgTable(
  "groups",
  {
    id: id(),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("groups_name_uq").on(sql`lower(${t.name})`),
    notBlank("groups_name_ck", t.name),
  ],
);

/** The app names a member by its person id. */
export const groupMembers = pgTable(
  "group_members",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    /** The order of the uploaded list. */
    position: integer("position").notNull().default(0),
  },
  (t) => [
    primaryKey({ name: "group_members_pk", columns: [t.groupId, t.personId] }),
    check("group_members_position_ck", sql`${t.position} >= 0`),
  ],
);

// ─── Templates (Epic 1) ────────────────────────────────────────────────────────

export const templates = pgTable(
  "templates",
  {
    id: id(),
    name: text("name").notNull(),
    /** JSON, not a table: fields are always read and saved together. */
    fields: jsonb("fields").$type<TemplateField[]>().notNull(),
    /** Optimistic locking for edits (`updateTemplate`); never shown to users. */
    revision: integer("revision").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("templates_name_uq").on(sql`lower(${t.name})`),
    notBlank("templates_name_ck", t.name),
    jsonArray("templates_fields_ck", t.fields, 1),
    check("templates_revision_ck", sql`${t.revision} >= 1`),
  ],
);

// ─── Collation requests & submissions (Epics 2–5) ──────────────────────────────
// A request is one launch of a template to a group. Each officer gets one submission (a
// "worksheet" in the UI), approved level by level by the approvers they chose.

export const collationRequests = pgTable(
  "collation_requests",
  {
    id: id(),
    /** Short external id, e.g. req_7k2m9q. */
    ref: text("ref").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    templateId: uuid("template_id").references(() => templates.id, {
      onDelete: "set null",
    }),
    groupId: uuid("group_id").references(() => groups.id, {
      onDelete: "set null",
    }),
    // 1.5 / 2.1 — copied at launch, so the request never changes when its template does.
    templateName: text("template_name").notNull(),
    fields: jsonb("fields").$type<TemplateField[]>().notNull(),
    approvalLevels: jsonb("approval_levels").$type<ApprovalLevel[]>().notNull(),
    deadlineDate: date("deadline_date", { mode: "string" }).notNull(),
    /** 2.1 — the end of deadline_date in SGT, computed by Postgres (matches `deadlineAtFromDate`). */
    deadlineAt: timestamp("deadline_at", { withTimezone: true })
      .notNull()
      .generatedAlwaysAs(
        sql`(deadline_date + time '23:59:59.999') at time zone 'Asia/Singapore'`,
      ),
    /** Set by the deadline sweep. */
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("collation_requests_ref_uq").on(t.ref),
    index("collation_requests_deadline_idx").on(t.deadlineAt),
    index("collation_requests_template_idx").on(t.templateId),
    index("collation_requests_group_idx").on(t.groupId),
    notBlank("collation_requests_name_ck", t.name),
    notBlank("collation_requests_ref_ck", t.ref),
    jsonArray("collation_requests_fields_ck", t.fields, 1),
    jsonArray(
      "collation_requests_approval_levels_ck",
      t.approvalLevels,
      1,
      MAX_APPROVAL_LEVELS,
    ),
  ],
);

/** The values and transitions are in `src/lib/domain/review.ts`. */
export const submissionStatus = pgEnum(
  "submission_status",
  SUBMISSION_STATUSES,
);

/** When it was finally approved is worked out, not stored (`getSubmission`). */
export const submissions = pgTable(
  "submissions",
  {
    id: id(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => collationRequests.id, { onDelete: "cascade" }),
    officerPersonId: uuid("officer_person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    project: text("project"),
    /** Copied from the officer at launch, so it does not change if they move department. */
    department: text("department"),
    status: submissionStatus("status").notNull().default("draft"),
    /** 3.2 — keyed by template field id. */
    values: jsonb("values")
      .$type<WorksheetValues>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    /** Optimistic locking: bumped on every change, so a stale tab cannot overwrite newer work. */
    revision: integer("revision").notNull().default(0),
    /** In review: the level deciding. Returned: the level it resumes at (4.3). */
    currentLevel: integer("current_level"),
    /** Times submitted; above 1 means resubmitted. */
    reviewRound: integer("review_round").notNull().default(0),
    /** 3.3 — goes up by 1 each time the worksheet changes hands (see `remarks.turn`). */
    turn: integer("turn").notNull().default(0),
    /** 4.2 — the last edit of the values, by the officer or the approver whose turn it was. */
    valuesEditedAt: timestamp("values_edited_at", { withTimezone: true }),
    valuesEditedById: uuid("values_edited_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    lastSubmittedAt: timestamp("last_submitted_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("submissions_officer_uq").on(t.requestId, t.officerPersonId),
    index("submissions_officer_idx").on(t.officerPersonId),
    check(
      "submissions_current_level_ck",
      sql`(${t.status} in ('in_review', 'returned')) = (${t.currentLevel} is not null) and ${t.currentLevel} >= 0`,
    ),
    // Auto-approval (5.1) can take a draft that was never submitted.
    check(
      "submissions_submitted_ck",
      sql`(${t.reviewRound} > 0) = (${t.lastSubmittedAt} is not null) and (${t.status} not in ('in_review', 'returned', 'approved') or ${t.reviewRound} >= 1)`,
    ),
    check(
      "submissions_counters_ck",
      sql`${t.revision} >= 0 and ${t.reviewRound} >= 0 and ${t.turn} >= 0`,
    ),
    check("submissions_values_ck", sql`jsonb_typeof(${t.values}) = 'object'`),
  ],
);

/**
 * 3.4 / 4.4 — the approver the officer chose for each level. Approvals stay when a later level
 * returns the worksheet, since resubmitting resumes there (4.3).
 */
export const submissionApprovers = pgTable(
  "submission_approvers",
  {
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    /** Position in the request's `approval_levels`. */
    level: integer("level").notNull(),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
  },
  (t) => [
    primaryKey({
      name: "submission_approvers_pk",
      columns: [t.submissionId, t.level],
    }),
    uniqueIndex("submission_approvers_person_uq").on(
      t.submissionId,
      t.personId,
    ),
    index("submission_approvers_person_idx").on(t.personId),
    check("submission_approvers_level_ck", sql`${t.level} >= 0`),
  ],
);

/** 3.3 — the thread between the officer and their approvers. */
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
    /**
     * 3.3 — the worksheet's turn when this was written. Shared once the worksheet has moved on
     * (`turn < submissions.turn`); until then only its author sees it, and may edit it.
     */
    turn: integer("turn").notNull(),
    createdAt: createdAt(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    /** Soft delete: hidden, kept for history. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("remarks_submission_idx").on(t.submissionId, t.createdAt),
    notBlank("remarks_body_ck", t.body),
    check("remarks_turn_ck", sql`${t.turn} >= 0`),
    check(
      "remarks_times_ck",
      sql`${t.editedAt} >= ${t.createdAt} and ${t.deletedAt} >= ${t.createdAt}`,
    ),
  ],
);

/**
 * 3.5 — the worksheet's turn when the user last opened its remarks. Shared remarks from that turn
 * on (shared since) are unread.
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
    readTurn: integer("read_turn").notNull(),
  },
  (t) => [
    primaryKey({
      name: "remark_reads_pk",
      columns: [t.submissionId, t.userId],
    }),
  ],
);

// ─── Audit history (7.4) ────────────────────────────────────────────────

export const auditEntity = pgEnum("audit_entity", AUDIT_ENTITY_TYPES);

/** Append-only. */
export const auditEvents = pgTable(
  "audit_events",
  {
    id: id(),
    /** Null for system actions. */
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** The actor's name at the time, or "System". */
    actorLabel: text("actor_label").notNull(),
    /** Text, not an enum, so a new action needs no migration; typed by `AuditAction`. */
    action: text("action").notNull(),
    entityType: auditEntity("entity_type").notNull(),
    /** Not a foreign key, so it outlives the row. */
    entityId: uuid("entity_id").notNull(),
    summary: text("summary").notNull(),
    details: jsonb("details").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "audit_events_details_ck",
      sql`${t.details} is null or jsonb_typeof(${t.details}) = 'object'`,
    ),
    notBlank("audit_events_summary_ck", t.summary),
    index("audit_events_created_idx").on(t.createdAt),
    index("audit_events_entity_idx").on(t.entityType, t.entityId),
  ],
);
