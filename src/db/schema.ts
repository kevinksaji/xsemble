import { sql } from "drizzle-orm";
import {
  bigint,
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

import type { TemplateField } from "@/lib/domain/fields";
import { SUBMISSION_STATUSES } from "@/lib/domain/status";
import type { WorksheetValues } from "@/lib/domain/worksheet";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// ─── People & accounts (7.2) ────────────────────────────────────────────

/** The app's own people directory, seeded and updated from group uploads. A person is identified by their email. */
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
  ],
);

export const accountStatus = pgEnum("account_status", [
  "pending",
  "active",
  "disabled",
]);

export const users = pgTable(
  "users",
  {
    id: id(),
    /** Every account is a person in the directory; their email is the sign-in and their name the display name. */
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    passwordHash: text("password_hash"),
    status: accountStatus("status").notNull().default("pending"),
    isSuperAdmin: boolean("is_super_admin").notNull().default(false),
    isPmo: boolean("is_pmo").notNull().default(false),
    failedLoginCount: integer("failed_login_count").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_person_uq").on(t.personId)],
);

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

export const setupTokenPurpose = pgEnum("setup_token_purpose", [
  "setup",
  "reset",
]);

/** One-time setup / reset links, valid for 72 hours (7.2). */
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

/** Sliding-window login throttle, keyed by `ip:<addr>` or `user:<name>`. */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: id(),
    key: text("key").notNull(),
    succeeded: boolean("succeeded").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("login_attempts_key_idx").on(t.key, t.createdAt)],
);

// ─── Groups (2.3) ──────────────────────────────────────────────────────────────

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
  (t) => [uniqueIndex("groups_name_uq").on(sql`lower(${t.name})`)],
);

/**
 * A member is an officer on a project, with that project's Approving Officer. 2.1 — each
 * project has one officer and one approver, so a project appears once per group.
 */
export const groupMembers = pgTable(
  "group_members",
  {
    id: id(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    project: text("project").notNull(),
    approverPersonId: uuid("approver_person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    uniqueIndex("group_members_project_uq").on(
      t.groupId,
      sql`lower(${t.project})`,
    ),
    index("group_members_group_idx").on(t.groupId),
  ],
);

// ─── Templates (Epic 1) ────────────────────────────────────────────────────────

export const templates = pgTable(
  "templates",
  {
    id: id(),
    name: text("name").notNull(),
    fields: jsonb("fields").$type<TemplateField[]>().notNull(),
    version: integer("version").notNull().default(1),
    /** 1.4 — "based on" indicator for templates created from an existing one. */
    basedOnTemplateId: uuid("based_on_template_id"),
    basedOnTemplateName: text("based_on_template_name"),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    updatedById: uuid("updated_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("templates_name_uq").on(sql`lower(${t.name})`)],
);

// ─── Collation requests & submissions (Epics 2–5) ──────────────────────────────

export const collationRequests = pgTable(
  "collation_requests",
  {
    id: id(),
    /** Short external id shown in the UI, e.g. req_7k2m9q. */
    ref: text("ref").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    templateId: uuid("template_id").references(() => templates.id, {
      onDelete: "set null",
    }),
    /** 2.1 — a request goes to one group; null if that group was later deleted. */
    groupId: uuid("group_id").references(() => groups.id, {
      onDelete: "set null",
    }),
    templateName: text("template_name").notNull(),
    templateVersion: integer("template_version").notNull(),
    /** 1.5 — frozen copy of the template fields at launch. */
    fields: jsonb("fields").$type<TemplateField[]>().notNull(),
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
    index("collation_requests_deadline_idx").on(t.deadlineAt),
    index("collation_requests_template_idx").on(t.templateId),
  ],
);

export const submissionStatus = pgEnum(
  "submission_status",
  SUBMISSION_STATUSES,
);

/** 2.1 — one worksheet per officer per project per request. */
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
    project: text("project").notNull(),
    department: text("department"),
    approverPersonId: uuid("approver_person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    status: submissionStatus("status").notNull().default("draft"),
    /** The worksheet's single set of values, keyed by template field id (2.1). */
    values: jsonb("values")
      .$type<WorksheetValues>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    /** Bumped on every autosave — guards against stale overwrites from another tab. */
    revision: integer("revision").notNull().default(0),
    statusChangedAt: timestamp("status_changed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    firstSubmittedAt: timestamp("first_submitted_at", { withTimezone: true }),
    lastSubmittedAt: timestamp("last_submitted_at", { withTimezone: true }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedById: uuid("decided_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // 2.1 — in one request each project has exactly one officer.
    uniqueIndex("submissions_project_uq").on(
      t.requestId,
      sql`lower(${t.project})`,
    ),
    index("submissions_request_idx").on(t.requestId),
    index("submissions_officer_idx").on(t.officerPersonId),
    index("submissions_approver_idx").on(t.approverPersonId),
  ],
);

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
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("remarks_submission_idx").on(t.submissionId, t.createdAt)],
);

/** 3.5 — "new remark" indicator: when each user last looked at a submission's remarks. */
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

/** 1.3 — File Upload cells, stored on local disk / volume. */
export const uploadedFiles = pgTable(
  "uploaded_files",
  {
    id: id(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    originalName: text("original_name").notNull(),
    storageKey: text("storage_key").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    uploadedById: uuid("uploaded_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [index("uploaded_files_submission_idx").on(t.submissionId)],
);

// ─── Audit history (7.4) ────────────────────────────────────────────────

export const auditEvents = pgTable(
  "audit_events",
  {
    id: id(),
    /** Null for system actions (auto-approve). */
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    actorLabel: text("actor_label").notNull(),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    summary: text("summary").notNull(),
    details: jsonb("details").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_events_created_idx").on(t.createdAt),
    index("audit_events_entity_idx").on(t.entityType, t.entityId),
  ],
);
