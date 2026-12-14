# xSemble Technical Documentation

xSemble is an internal data-collation tool for PMG. This document describes what the product does,
how it is built, and how to run, change and operate it.

It has two parts:

- **Part A: System reference.** Architecture, data model, domain rules, security, error handling,
  operations and testing.
- **Part B: Requirements.** The user stories and their acceptance criteria (formerly
  `docs/PLAN.md`). **Part B is the single source of truth for what the product must do.** Read
  the relevant story before changing behaviour, and reference its ID (e.g. `// 2.7`) in code
  comments where a rule comes from it.

Related documents:

| Document                                         | What it is for                                          |
| ------------------------------------------------ | ------------------------------------------------------- |
| [`ONBOARDING.md`](ONBOARDING.md)                 | Reading roadmap through the codebase for new developers |
| [`USER_GUIDE.md`](USER_GUIDE.md)                 | How to use xSemble, for every role                      |
| [`../CLAUDE.md`](../CLAUDE.md)                   | Coding conventions for contributors and agents          |
| [`../README.md`](../README.md)                   | Quick start, commands and deployment checklist          |
| [`DEMO.md`](DEMO.md)                             | A scripted demo on seeded data                          |
| [`TEST-PLAN.md`](TEST-PLAN.md)                   | Manual test plan for the seeded approval flow           |
| [`sample-data/README.md`](sample-data/README.md) | Sample spreadsheets used by the demo and test plans     |

---

## Contents

**Part A: System reference**

1. [Product overview](#1-product-overview)
2. [Roles and personas](#2-roles-and-personas)
3. [Glossary](#3-glossary)
4. [Technology stack](#4-technology-stack)
5. [Architecture](#5-architecture)
6. [Data model](#6-data-model)
7. [Domain rules](#7-domain-rules)
8. [Feature flows](#8-feature-flows)
9. [Routes, actions and endpoints](#9-routes-actions-and-endpoints)
10. [Authentication and security](#10-authentication-and-security)
11. [Error handling](#11-error-handling)
12. [UI conventions](#12-ui-conventions)
13. [Audit history](#13-audit-history)
14. [Configuration](#14-configuration)
15. [Development workflow](#15-development-workflow)
16. [Testing](#16-testing)
17. [Deployment and operations](#17-deployment-and-operations)
18. [Extending xSemble](#18-extending-xsemble)

**Part B: Requirements**

- [Epic 1: Template Management](#epic-1-template-management)
- [Epic 2: Collation Request Management](#epic-2-collation-request-management)
- [Epic 3: Officer Submission](#epic-3-officer-submission)
- [Epic 4: Review and Approval](#epic-4-review-and-approval)
- [Epic 5: Deadline Automation](#epic-5-deadline-automation)
- [Phase 2 enhancements](#phase-2-enhancements)
- [Epic 7: Accounts, Sign-in and Audit](#epic-7-accounts-sign-in-and-audit)
- [Workflow status model](#workflow-status-model)

---

# Part A: System reference

## 1. Product overview

**Phase 1 product backlog: Template → Fill → Approve → Download.**

xSemble simplifies and streamlines product data collation across PMG. Phase 1 optimises the
existing collation process:

1. A **PMO** designs a **template** (the columns to collect) or imports one from an Excel file.
2. The PMO **launches a collation request** from the template to a **group** of Officers, with a
   deadline and a list of **approval levels** (Head → DD → Director by default). Worksheets can be
   pre-filled from an Excel file or from an earlier request.
3. Each **Officer (PMC)** gets one **worksheet**: one row of values under the template's columns,
   after a locked PMC column holding their name. They name the worksheet's **project**, choose an
   **approver for each level**, and submit.
4. Each **approver**, in level order, approves it (on to the next level), corrects its values, or
   **returns** it to the Officer with a remark. A resubmission resumes at the level that returned
   it.
5. The PMO watches progress and downloads every approved worksheet as one line of the
   **Master Worksheet** (`.xlsx`).
6. At the deadline (23:59 SGT), a scheduled sweep **auto-approves** undecided work and marks
   empty worksheets **Not submitted**.

In the longer term, the goal is to reduce repeated collation by keeping product information current,
so the PMO can retrieve it when needed.

**Phase 1 boundaries.** No email or push notifications (inboxes show badges and counts). No file
storage: the app stores values only, never uploaded files. No email-based password reset: the
super admin hands out one-time setup links.

**Branding.** The header shows **xSemble** with an orange logo of two sheets merging into one (the
Lucide `combine` icon, also the favicon).

## 2. Roles and personas

| Role              | Where it comes from                                   | What they do                                                                                         |
| ----------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **PMO**           | `users.role = 'pmo'`, granted by the super admin      | Builds templates, manages groups, launches requests, tracks progress, downloads the Master Worksheet |
| **Officer (PMC)** | Having a worksheet (`submissions.officer_person_id`)  | Fills in their worksheet, names the project, chooses approvers, submits, handles returns             |
| **Approver**      | Being in a worksheet's chain (`submission_approvers`) | At their level: reviews, corrects values, approves or returns                                        |
| **Super admin**   | `users.role = 'super_admin'`, created once from env   | Creates, activates, disables and resets accounts; grants or removes the PMO role                     |

Key points:

- **One account per person.** Officer and approver are not stored roles: they come from
  assignments, so one person can be both (an Officer on one request, an approver on another).
- **PMO and super admin are separate.** An account has exactly one role (`member`, `pmo` or
  `super_admin`), so the super admin can never also be PMO (`super_admin_not_pmo`); a person who
  does both needs a second account.
- The **PMO cannot see remarks**. The remarks thread is private to the Officer and their approvers.
- Approvers see a worksheet only after it has been submitted at least once (`reviewRound > 0`).

## 3. Glossary

| Term                         | Meaning                                                                                                                                                                                               |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Template                     | Reusable field structure (name, type, required flag, dropdown values, order). Holds columns only, never data.                                                                                         |
| Collation request / exercise | A launched instance of a template with recipients, approval levels and a deadline. Has a short external ref such as `req_7k2m9q`.                                                                     |
| Submission / worksheet       | One Officer's worksheet in a request: a single set of values, one per template field, after a locked PMC column with the Officer's name. Called `submissions` in the database, "worksheet" in the UI. |
| PMC                          | The Officer who fills a worksheet. Also the name of the worksheet's built-in first column and the first column of every import / export spreadsheet.                                                  |
| Master Worksheet             | Consolidated view of all Approved and Auto-approved worksheets for a request, one line per Officer.                                                                                                   |
| Group                        | Saved, reusable set of Officers for assigning requests.                                                                                                                                               |
| Approval level               | One step of a request's approval, such as Head, DD or Director. Set by the PMO, in order, at launch.                                                                                                  |
| Approval chain               | A worksheet's approvers, one per approval level, chosen by its Officer. Each level approves in turn before the worksheet reaches the PMO.                                                             |
| Pre-fill                     | Starting values for a request's worksheets, from an Excel file (2.7) or an earlier request (2.10).                                                                                                    |
| Turn                         | Who may act on a worksheet now: the Officer (Draft, Returned) or the approver at the current level (In review).                                                                                       |
| Deadline sweep               | The scheduled job that closes requests past their deadline (Epic 5).                                                                                                                                  |
| People directory             | The `people` table: everyone the app knows about, with or without an account.                                                                                                                         |
| PMG                          | The organisation across which product data is collated.                                                                                                                                               |

## 4. Technology stack

| Concern      | Choice                                                                                             |
| ------------ | -------------------------------------------------------------------------------------------------- |
| Runtime      | Node 26 (`.nvmrc`, `engines`), managed with `nvm` locally                                          |
| Framework    | Next.js 16.4 App Router, React 19.3, TypeScript (strict)                                           |
| Database     | PostgreSQL 17, via Drizzle ORM 0.45 and `pg` (connection pool)                                     |
| Migrations   | `drizzle-kit` generates SQL from `src/db/schema.ts` into `drizzle/`                                |
| ER diagram   | `drizzle-dbml-generator` writes `docs/schema.dbml` from `src/db/schema.ts` (`npm run schema:dbml`) |
| UI           | shadcn/ui on Base UI (not Radix), Tailwind CSS 4, Lucide icons, Geist font, `sonner` toasts        |
| Tables       | TanStack Table v9 behind one `DataTable` component                                                 |
| Forms        | React Hook Form 7 + Zod 4 (`@hookform/resolvers`), or native forms with `useActionState`           |
| Validation   | Zod everywhere: env vars (t3-env), action inputs, form schemas                                     |
| Spreadsheets | `exceljs` (read/write `.xlsx`), `csv-parse` (`.csv`), `jszip` (raw xlsx XML for dropdowns)         |
| Passwords    | `@node-rs/argon2` (argon2id)                                                                       |
| Dates        | `date-fns`; all deadlines in SGT (UTC+8, no DST)                                                   |
| Logging      | `pino`, JSON lines on stdout                                                                       |
| Tests        | Vitest 5 with PGlite (in-process Postgres, no Docker)                                              |
| Packaging    | Multi-stage Dockerfile (`runner` and `tools` targets), Docker Compose, Kubernetes                  |

`next.config.ts` sets `output: "standalone"`, keeps `@node-rs/argon2` and `exceljs` as server
externals, enables `authInterrupts` (for `forbidden()`), and raises the Server Action body limit to
12 MB so a spreadsheet just over the 10 MB app limit gets a clear message rather than a framework
error. Cache Components are deliberately off: every page is per-user and session-gated.

> **Next.js version note.** This Next.js version has breaking changes from older releases
> (for example `src/proxy.ts` replaces `middleware.ts`, and `PageProps<"/route">` /
> `RouteContext<"/route">` are generated types). Read `node_modules/next/dist/docs/` before
> writing framework code (see `AGENTS.md`).

## 5. Architecture

### 5.1 Layers and data flow

Data flows one way, and ESLint enforces the boundaries (`eslint.config.mjs`).

```
                         READS                                      WRITES
  ┌───────────────────────────────────┐          ┌───────────────────────────────────┐
  │ Server Component (src/app/**)     │          │ Client UI ("use client")          │
  └───────────────┬───────────────────┘          └───────────────┬───────────────────┘
                  │                                              │ useServerAction().run(...)
  ┌───────────────▼───────────────────┐          ┌───────────────▼───────────────────┐
  │ src/data/<domain>.ts              │          │ src/actions/<domain>.ts           │
  │ "server-only", auth-checked DAL   │          │ "use server", defineAction:       │
  │ (requireUser / requirePmo …)      │          │ auth → Zod parse → handler        │
  └───────────────┬───────────────────┘          └───────────────┬───────────────────┘
                  └──────────────────┬───────────────────────────┘
                     ┌───────────────▼───────────────────┐
                     │ src/repositories/<domain>.ts      │  Drizzle only. Applies pure
                     │ returns { ok: true … } | failure  │  rules from src/lib/domain/
                     └───────────────┬───────────────────┘
                     ┌───────────────▼───────────────────┐
                     │ PostgreSQL (src/db/schema.ts)     │
                     └───────────────────────────────────┘
```

| Layer                                                               | Rule                                                                                                                                                                                                                 |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`                                                          | Routing only. Route-private UI lives in `<segment>/_components/`.                                                                                                                                                    |
| `src/app/**`, `src/components/**` (UI)                              | Never import `@/repositories/*`, `@/lib/db` or `@/db/*`, not even for types. Types are re-exported from `src/data/`.                                                                                                 |
| `src/data/`                                                         | `import "server-only"`. Every function checks identity and role before reading.                                                                                                                                      |
| `src/actions/`                                                      | `"use server"`. Mutations only (Server Actions are sequential POSTs). Two narrow exceptions are typeahead searches for pickers (`searchPeopleAction`, `searchApproversAction`), which re-check auth and return data. |
| `src/actions/`, `src/data/`                                         | Reach the database only through repositories (type imports allowed).                                                                                                                                                 |
| `src/repositories/`                                                 | Drizzle queries. Return results, not exceptions.                                                                                                                                                                     |
| `src/lib/domain/`                                                   | Pure business rules: no I/O, fully unit-tested.                                                                                                                                                                      |
| `src/repositories/`, `src/lib/domain/`, `src/lib/jobs/`, `scripts/` | Must not import Next-only modules (`next/headers`, `next/navigation`, `next/cache`, `@/lib/auth/dal`, `@/lib/define-action`, `@/lib/errors/server`), because scripts load them in plain Node.                        |
| `src/app/api/**`                                                    | Route Handlers may call repositories directly after their own validation and auth.                                                                                                                                   |

`src/proxy.ts` is only an **optimistic** redirect: a request without the session cookie goes to
`/login` (or gets a 401 problem response under `/api/`). Every page, action and route handler
re-checks identity and role on the server.

### 5.2 Directory layout

```
src/
  app/                     Routes (App Router)
    (auth)/login           Sign in
    (auth)/setup/[token]   Set a password from a one-time link
    (app)/requests         PMO: request list, launch (new), request detail, PMO worksheet view
    (app)/templates        PMO: template library, new, edit
    (app)/groups           PMO: groups
    (app)/worksheets       Officer: inbox and worksheet
    (app)/reviews          Approver: review queue and review page
    (app)/audit            PMO and super admin: audit history
    (app)/admin/accounts   Super admin: accounts
    (app)/account/password Change your own password
    api/health, api/health/ready, api/requests/[ref]/export
  actions/                 "use server" mutations, one file per domain
  data/                    server-only reads for Server Components
  repositories/            Drizzle queries
  db/schema.ts             The whole database schema
  components/
    ui/                    shadcn (generated; never hand-edit or delete)
    common/                DataTable, ErrorSummary, ConfirmDialog, pickers, tone, …
    layout/                Header, nav, user menu, ActionBar, PageHeader
    worksheet/             WorksheetGrid, CellEditor, RemarksPanel, ApprovalProgress, …
    groups/ templates/ requests/ auth/
  hooks/                   useServerAction, useWorksheetAutosave, useUnsavedChangesWarning
  lib/
    auth/                  Sessions, passwords, tokens, DAL guards, navigation
    domain/                Pure rules (review cycle, access, fields, values, imports, deadlines)
    errors/                Catalog, results, presentation, problem details, references
    schemas/               Zod form schemas shared by forms and actions
    jobs/scheduled.ts      The scheduled work (deadline sweep, pruning)
    spreadsheet.ts         Reading/writing xlsx and csv
    xlsx-lists.ts          Reading Excel dropdowns from raw sheet XML
    master-export.ts       Master Worksheet layout
    define-action.ts       defineAction / defineFormAction
    bootstrap.ts           First-boot super admin and the in-app sweep timer
    db.ts env.ts logger.ts client-ip.ts forms.ts pagination.ts
  instrumentation.ts       Runs bootstrap on server start; logs request errors with digest
  proxy.ts                 Optimistic sign-in redirect
scripts/                   migrate, deploy-migrate (Vercel), reset-db, seed, run-deadline-sweep,
                           reset-super-admin, schema-dbml
drizzle/                   SQL migrations and snapshots
docs/                      This document, user guide, test plans, sample data
```

### 5.3 Request lifecycle of a typical write

Saving a worksheet cell, end to end:

1. The Officer edits a cell in `WorksheetGrid`. `useWorksheetAutosave` waits 1.2 s after the last
   edit, then calls `saveValuesAction({ id, values, revision })` through `callAction`.
2. `defineAction` runs `requireUser()`, parses the input with Zod and calls the handler.
3. The handler calls `saveWorksheetValues()` in `src/repositories/worksheets.ts`, which opens a
   transaction and `lockForWrite()`s the row (`SELECT … FOR UPDATE`).
4. `lockForWrite` builds the worksheet's parties (`partiesOf`), works out the viewer
   (`viewerOf` / `threadMember`) and access (`worksheetAccess`), and refuses with `not_found`,
   `worksheet_deadline_passed`, `worksheet_stale` (revision mismatch) or `not_your_turn`.
5. The values are trimmed to the template's fields (`pickFieldValues`), saved, and the revision
   bumped. If an approver made the edit, a `submission.edit` audit event names the changed fields.
6. The action returns `{ ok: true, data: { revision } }`, and the hook keeps the new revision for
   the next save. A failure is presented by kind (section 11).

## 6. Data model

The schema lives in `src/db/schema.ts`, which is the source of truth. All ids are random UUIDs
(`gen_random_uuid()`), all timestamps are `timestamptz`, and `updated_at` is set by the
`set_updated_at` trigger on every UPDATE, however the row is written. Link tables
(`group_members`, `remark_reads`) are keyed by their pair of ids, not an id of their own. The
rules Postgres enforces itself are listed in [6.5](#65-constraints-the-database-enforces).

### 6.1 Entity relationships

GitHub and VS Code (with the _Markdown Preview Mermaid Support_ extension) draw this diagram. It
shows the main relationships and key columns. Left out for readability: the
`submissions.values_edited_by_id` link to `users` (`ON DELETE SET NULL`). Who created a template,
group or request is not stored on the row: the audit history records it (§13). The full generated
schema, with every column, index and foreign key, is
`docs/schema.dbml` (`npm run schema:dbml`; open it with a DBML preview extension).

```mermaid
---
config:
  layout: elk
---
erDiagram
    people ||--o| users : "has account"
    users ||--o{ sessions : "signs in"
    users ||--o{ setup_tokens : "set up or reset by"
    groups ||--o{ group_members : has
    people ||--o{ group_members : "member of"
    templates |o--o{ collation_requests : "launched from (set null)"
    groups |o--o{ collation_requests : "sent to (set null)"
    collation_requests ||--o{ submissions : "one per officer (cascade)"
    people ||--o{ submissions : "officer of"
    submissions ||--o{ submission_approvers : "approval chain (cascade)"
    people ||--o{ submission_approvers : "approver at a level"
    submissions ||--o{ remarks : "thread (cascade)"
    users ||--o{ remarks : writes
    submissions ||--o{ remark_reads : "read marks (cascade)"
    users ||--o{ remark_reads : reads
    users |o--o{ audit_events : "actor (set null)"

    people {
        uuid id PK
        text name
        text email UK "unique ignoring case"
        text department
    }
    users {
        uuid id PK
        uuid person_id FK,UK
        text password_hash "null until set"
        account_status status "pending, active, disabled"
        user_role role "member, pmo, super_admin"
    }
    sessions {
        text id PK "sha256 of the cookie token"
        uuid user_id FK
        timestamptz expires_at
    }
    setup_tokens {
        uuid id PK
        text token_hash UK
        uuid user_id FK
        setup_token_purpose purpose "setup, reset"
        timestamptz used_at
    }
    groups {
        uuid id PK
        text name UK
    }
    group_members {
        uuid group_id PK,FK
        uuid person_id PK,FK
        integer position
    }
    templates {
        uuid id PK
        text name UK
        jsonb fields "the columns"
        integer revision "optimistic lock, hidden"
    }
    collation_requests {
        uuid id PK
        text ref UK "req_7k2m9q"
        uuid template_id FK
        uuid group_id FK
        jsonb fields "frozen at launch"
        jsonb approval_levels "frozen at launch"
        date deadline_date
        timestamptz deadline_at "generated: 23:59 SGT"
        timestamptz closed_at "set by the sweep"
    }
    submissions {
        uuid id PK
        uuid request_id FK
        uuid officer_person_id FK
        text project
        submission_status status
        jsonb values
        integer revision "optimistic lock"
        integer current_level
        integer review_round
        integer turn "up by 1 at each hand-over"
        timestamptz last_submitted_at
    }
    submission_approvers {
        uuid submission_id PK,FK
        integer level PK
        uuid person_id FK "once per chain"
        timestamptz approved_at
    }
    remarks {
        uuid id PK
        uuid submission_id FK
        uuid author_user_id FK
        text body
        integer turn "the turn it was written in"
        timestamptz deleted_at "soft delete"
    }
    remark_reads {
        uuid submission_id PK,FK
        uuid user_id PK,FK
        integer read_turn "turn when last opened"
    }
    audit_events {
        uuid id PK
        uuid actor_user_id FK
        text action
        audit_entity entity_type
        uuid entity_id "not a foreign key"
        text summary
    }
    login_attempts {
        uuid id PK
        inet ip "failures only"
    }
```

### 6.2 Tables

| Table                  | Purpose                                                                                                  | Notable columns and constraints                                                                                                                                                                                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `people`               | The people directory: Officers, approvers, PMO, super admin. Filled from group members and new accounts. | `email` required, shaped like an email and unique ignoring case (`lower(email)`); `department` optional                                                                                                                                                                                    |
| `users`                | Sign-in accounts. Every account is a person. Disabled, never deleted.                                    | `person_id` unique (one account per person), `password_hash` (null until set), `status` enum `pending`/`active`/`disabled`, `role` enum `member`/`pmo`/`super_admin` (one super admin), `failed_login_count`, `locked_until`, `last_login_at`. Active ⇔ has a password; pending ⇔ has none |
| `sessions`             | Server-side sessions, 12 hours each                                                                      | `id` is `sha256(token)`; the raw token only lives in the cookie                                                                                                                                                                                                                            |
| `setup_tokens`         | One-time setup / reset links, 72 hours                                                                   | `token_hash` unique, `purpose` enum `setup`/`reset`, `used_at`; at most one unused per account                                                                                                                                                                                             |
| `login_attempts`       | Per-IP sign-in throttle                                                                                  | One row per failed sign-in (successes are audited); `ip` (`inet`); index on `(ip, created_at)`; pruned after 24 hours                                                                                                                                                                      |
| `groups`               | Reusable sets of Officers                                                                                | `name` unique ignoring case                                                                                                                                                                                                                                                                |
| `group_members`        | A person in a group                                                                                      | Primary key `(group_id, person_id)`, so the app names a member by person id; `position` keeps upload order; cascade on group delete                                                                                                                                                        |
| `templates`            | Worksheet designs                                                                                        | `name` unique ignoring case; `fields` JSONB (`TemplateField[]`); `revision` for optimistic locking (never shown)                                                                                                                                                                           |
| `collation_requests`   | One launch of a template to a group                                                                      | `ref` unique; frozen `template_name`, `fields`, `approval_levels`; `deadline_date` (string `YYYY-MM-DD`); `deadline_at` generated from it (23:59 SGT); `closed_at` set by the sweep; `template_id` and `group_id` set null on delete                                                       |
| `submissions`          | One worksheet per Officer per request                                                                    | Unique `(request_id, officer_person_id)`; `status` enum; `values` JSONB; `revision`; `current_level`; `review_round`; `turn` (see 8.6); `values_edited_at/_by_id`; `last_submitted_at` (set ⇔ `review_round > 0`). When it was approved is worked out, not stored (see below)              |
| `submission_approvers` | A worksheet's approval chain                                                                             | Primary key `(submission_id, level)`; unique `(submission_id, person_id)` (nobody at two levels); `person_id` (the only one who can approve at that level); `approved_at`                                                                                                                  |
| `remarks`              | The worksheet's comment thread                                                                           | `author_user_id`, `body`, `turn` (the worksheet's turn when written), `edited_at`, soft-delete `deleted_at`; index `(submission_id, created_at)`                                                                                                                                           |
| `remark_reads`         | When each user last read a worksheet's remarks (unread indicator)                                        | Primary key `(submission_id, user_id)`, no id of its own; `read_turn`, the worksheet's turn when they last opened the thread                                                                                                                                                               |
| `audit_events`         | Append-only log of workflow and account events                                                           | `actor_user_id` (null for system), `actor_label` (name at the time, or "System"), `action` (text, typed `AuditAction`), `entity_type` (enum `audit_entity`), `entity_id` (uuid, required, not a foreign key), `summary`, `details` JSONB object                                            |

### 6.3 JSON column shapes

```ts
// templates.fields and collation_requests.fields
type TemplateField = {
  id: string; // "f_" + 12 hex chars, stable across edits
  name: string; // unique ignoring case, ≤ 120 chars
  type: "text" | "number" | "currency" | "date" | "dropdown";
  required: boolean;
  options: string[]; // Dropdown only (≤ 200 options, each ≤ 200 chars); [] otherwise
};

// collation_requests.approval_levels — identified by position (level 0, 1, …)
type ApprovalLevel = { name: string }; // 1–10 levels, names unique ignoring case, ≤ 60 chars

// submissions.values — keyed by field id
type WorksheetValues = Record<string, string | number | null>;
```

Stored value shapes by field type: Text → string; Number → number; Currency → number rounded to
the cent; Date → `"YYYY-MM-DD"` string; Dropdown → one of the field's options, exactly as written
in the template.

### 6.4 Freezing and deletion semantics

- **A launched request never changes when its template does (1.5).** Launch copies the template's
  name, fields and the approval levels into the request. Templates have no user-facing versions.
- **Deleting a template (1.7)** sets `collation_requests.template_id` to null. Requests keep their
  frozen copy, and the request page shows the frozen name.
- **Deleting a group (2.11)** sets `collation_requests.group_id` to null. The request keeps its
  worksheets but can no longer add Officers (`request_group_deleted`).
- **Deleting a request (2.12)** cascades to its submissions, their chains, remarks and read
  markers.
- People with accounts, worksheets, chain links or group memberships cannot be deleted
  (`restrict`).
- **Accounts are disabled, never deleted (7.2).** The app has no way to delete one, so who wrote a
  remark is never lost. The foreign keys to `users` only matter for a delete done by hand:
  `values_edited_by_id` and `audit_events.actor_user_id` are cleared (`set null`) and
  `remarks.author_user_id` refuses it (`restrict`).

### 6.5 Constraints the database enforces

Postgres refuses a row that breaks these, whoever writes it (the app, a script or psql). The app
checks the same rules first with Zod and the domain rules, so users see a friendly message;
these are the safety net. `src/db/constraints.test.ts` tries to break each one.

| Constraint                                                                                                                                | Rule                                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `user_role` enum                                                                                                                          | An account has exactly one role: member, PMO or super admin, never both PMO and super admin (7.2)                           |
| `submissions_current_level_ck`                                                                                                            | `current_level` is set exactly when the status is `in_review` or `returned`, and is ≥ 0                                     |
| `submissions_submitted_ck`                                                                                                                | `review_round > 0` exactly when `last_submitted_at` is set; in review, returned and approved worksheets have been submitted |
| `users_password_ck`                                                                                                                       | An active account has a password; a pending one has none                                                                    |
| `users_one_super_admin_uq` (partial unique index)                                                                                         | At most one account with the `super_admin` role (7.2)                                                                       |
| `setup_tokens_one_open_uq` (partial unique index)                                                                                         | At most one unused setup or reset link per account                                                                          |
| `submission_approvers_pk`, `submission_approvers_person_uq`                                                                               | One approver per level; nobody at two levels of one chain (3.4)                                                             |
| `sessions_expiry_ck`, `setup_tokens_expiry_ck`, `setup_tokens_used_ck`, `remarks_times_ck`                                                | Times in order: nothing expires, is used, edited or deleted before it was created                                           |
| `submissions_counters_ck`, `remarks_turn_ck`, `submission_approvers_level_ck`, `group_members_position_ck`, `users_failed_login_count_ck` | Counters, turns, levels and positions are not negative                                                                      |
| `templates_revision_ck`                                                                                                                   | A template's revision starts at 1                                                                                           |
| `*_name_ck`, `collation_requests_ref_ck`, `remarks_body_ck`, `audit_events_summary_ck`                                                    | Names, refs, remarks and summaries are not blank                                                                            |
| `people_email_ck`                                                                                                                         | An email looks like one: something@something, no spaces (Zod checks it fully first)                                         |
| `templates_fields_ck`, `collation_requests_fields_ck`                                                                                     | At least one field (1.2)                                                                                                    |
| `collation_requests_approval_levels_ck`                                                                                                   | One to 10 approval levels (2.1)                                                                                             |
| `submissions_values_ck`, `audit_events_details_ck`                                                                                        | Values and audit details are JSON objects                                                                                   |
| `audit_entity` enum                                                                                                                       | An audit event is about a template, group, request, submission or account                                                   |
| `login_attempts.ip` (`inet`)                                                                                                              | Only a valid IP address is stored                                                                                           |
| `collation_requests.deadline_at` (generated)                                                                                              | Always the end of `deadline_date` in SGT; it cannot be written, only computed                                               |
| `set_updated_at` trigger                                                                                                                  | `updated_at` is set on every UPDATE of people, users, groups, templates and submissions                                     |

The trigger and the clean-up before the constraints live only in the migrations (`drizzle/0012`,
`0013`, `0014`), because Drizzle cannot describe them.

**Worked out, not stored.** When a worksheet was finally approved is the last level's
`submission_approvers.approved_at` for Approved, and the request's `closed_at` for Auto-approved
(the sweep closes the request in the same transaction). `getSubmission` computes it as
`decidedAt`, so the two can never disagree.

### 6.6 Concurrency controls

| Mechanism                        | Where                                                    | Protects against                                          |
| -------------------------------- | -------------------------------------------------------- | --------------------------------------------------------- |
| `templates.revision`             | `updateTemplate` compares `expectedRevision`             | Two PMOs saving the same template (`template_stale`)      |
| `submissions.revision`           | Every worksheet write names the revision it started from | A stale tab overwriting newer work (`worksheet_stale`)    |
| `SELECT … FOR UPDATE`            | Worksheet writes, decisions, adding Officers, the sweep  | Concurrent writes to one worksheet or request             |
| `FOR UPDATE SKIP LOCKED`         | `processDueDeadlines`                                    | Several replicas or the CronJob sweeping the same request |
| `pg_advisory_xact_lock(4242001)` | `bootstrapSuperAdmin`                                    | Two replicas creating the super admin on first boot       |
| One transaction per launch       | `launchRequest`                                          | A refused launch leaving a new template behind            |

### 6.7 Migrations

Migrations live in `drizzle/` (SQL plus `meta/` snapshots and journal). Change `schema.ts`, run
`npm run drizzle:generate`, review the SQL, and apply with `npm run migrate`. History so far:

| Migration                          | Change                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0000_init`                        | Initial schema                                                                                                                                                                                                                                                                                                                                                          |
| `0001_boring_mandarin`             | Early adjustments                                                                                                                                                                                                                                                                                                                                                       |
| `0002_worksheet_values`            | Worksheet values as one JSON set per submission                                                                                                                                                                                                                                                                                                                         |
| `0003_one_officer_per_project`     | One worksheet per Officer per request                                                                                                                                                                                                                                                                                                                                   |
| `0004_drop_import_batches`         | Removed stored import batches (pre-fill is never stored)                                                                                                                                                                                                                                                                                                                |
| `0005_email_sign_in`               | Sign in with email from the people directory                                                                                                                                                                                                                                                                                                                            |
| `0006_person_email_required`       | People require an email                                                                                                                                                                                                                                                                                                                                                 |
| `0007_officer_first`               | Officer-first worksheets (PMC column)                                                                                                                                                                                                                                                                                                                                   |
| `0008_drop_file_uploads`           | Removed the File Upload field type; such columns became Text                                                                                                                                                                                                                                                                                                            |
| `0009_drop_template_based_on`      | Copies keep no link to their source template                                                                                                                                                                                                                                                                                                                            |
| `0010_approval_chain`              | `submission_approvers`; single approvers became level 0 of a chain                                                                                                                                                                                                                                                                                                      |
| `0011_review_statuses`             | Old statuses mapped onto the review cycle's statuses                                                                                                                                                                                                                                                                                                                    |
| `0012_constraints_and_cleanup`     | Template versions removed (`version` → hidden `revision`); unused `approved_by_id`, `decided_by_id`, `first_submitted_at` dropped; pair keys for `group_members` and `remark_reads`; generated `deadline_at`; CHECK constraints; `audit_entity` enum; `updated_at` trigger                                                                                              |
| `0013_integrity_and_normalisation` | The rules above that the app alone enforced (one super admin, password ⇔ active, one open setup link, nobody twice in a chain, submission round ⇔ time, field and level counts, email shape, times in order); `decided_at` and `login_attempts.succeeded` dropped; `submission_approvers` keyed by `(submission_id, level)`; `audit_events.entity_id` uuid and required |
| `0014_roles_turns_and_cleanup`     | `is_pmo` and `is_super_admin` replaced by the `role` enum; remark visibility and unread marks by turn number (`submissions.turn`, `remarks.turn`, `remark_reads.read_turn`) instead of `turn_started_at` and `last_read_at`; `login_attempts.ip` as `inet` (old rows cleared); unused `created_by_id` and `updated_by_id` columns dropped                               |

`src/db/migrations.test.ts` builds a database at migration 0009 with a worksheet in every old
state, applies 0010 and 0011, and checks the data is mapped correctly; a second test builds at
0011 with rows the 0012 constraints would refuse and checks they are cleaned up, a third does
the same for 0013 from 0012, and a fourth checks 0014 maps the flags to roles and the remark times
to turns. Write a similar
test for any migration that transforms data.

`drizzle-kit generate` asks whether a new column renames an old one; that prompt needs a real
terminal. After generating, add by hand anything Drizzle cannot describe (data clean-up,
triggers) and check the statement order (an old primary key must be dropped before a new one is
added).

## 7. Domain rules

All rules below are pure functions in `src/lib/domain/`, unit-tested, and applied by repositories.

### 7.1 The review cycle (`review.ts`)

Statuses (a Postgres enum generated from `SUBMISSION_STATUSES`, so code and database share one
list):

| Status          | Label         | Turn holder                 | Meaning                                                                     |
| --------------- | ------------- | --------------------------- | --------------------------------------------------------------------------- |
| `draft`         | Draft         | Officer                     | Being prepared                                                              |
| `in_review`     | In review     | Approver at `current_level` | Submitted; that level decides                                               |
| `returned`      | Returned      | Officer                     | Returned with remarks; `current_level` remembers the level that returned it |
| `approved`      | Approved      | Nobody (finished)           | Approved at every level                                                     |
| `auto_approved` | Auto-approved | Nobody (finished)           | Approved by the deadline sweep                                              |
| `not_submitted` | Not submitted | Nobody (finished)           | Deadline passed with no values                                              |

Transitions:

```
draft ──submit──► in_review(0) ──approve──► in_review(1) … ──approve(last)──► approved
                       │                         │
                       └──────return──► returned(level) ◄┘
returned(level) ──submit──► in_review(level)          (earlier approvals are kept)

At the deadline (atDeadline):
  in_review (any level)              → auto_approved
  draft / returned with any values   → auto_approved (as filled, blanks kept)
  draft / returned with no values    → not_submitted
  approved / auto_approved / not_submitted → unchanged
```

- `submit` increments `review_round`; a round above 1 is shown as "Resubmitted".
- `approve` and `returnAt` require `status = in_review` and `current_level` to equal the deciding
  level; otherwise the repository returns `status_changed`.
- Helpers: `isApproved` (approved or auto-approved: counts for the Master Worksheet),
  `isWithOfficer` (draft, returned, not submitted), `isFinished`, `turnHolder`.

**Progress (4.5).** `levelSteps` gives one step per approval level (`done` with who and when,
`current`, `returned`, `upcoming` or `closed`); the Approval progress card lists them, and the
worksheet's status badge shows the outcome. Tables show
`ApprovalStage`: `stageSummary`'s two lines, e.g. "DD (2 of 3)" / "Faisal", "Returned by DD" /
"With the officer", or "Auto-approved" / "1 of 3 levels approved", over a bar with one segment per
level from `levelSteps` (green done, blue current, orange returned, grey to come or closed), with
a tooltip and screen-reader text listing every level (the Officer's inbox and the PMO's tracking
table). The review list shows `ApprovalStepper` instead: `stepperSteps` puts the Officer's step
before the level steps (**Submitted**, done, once sent; **With officer**, current, while a draft
or returned; **Not submitted**, closed, if the deadline came first) and marks the viewer's
own level, drawn as icons joined by lines (green done, blue current, orange returned, grey to come
or closed) with "(you)" under the viewer's level and the same tooltip and screen-reader list.

### 7.2 Access (`access.ts`)

`viewerOf(parties, user, view)` decides whether the signed-in user may open a worksheet on a given
screen:

| Screen (`view`) | Allowed when                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------- |
| `officer`       | The user is the worksheet's Officer                                                           |
| `approver`      | The user is in the chain at some level **and** the worksheet has been submitted at least once |
| `pmo`           | The user has the PMO role                                                                     |

The review queue lists a draft to the approvers its Officer has named (4.1), but listing is not
opening: `viewerOf` still needs a submission, and `listApproverQueue` returns a draft's values as
null, so an approver never sees a draft's values.

`worksheetAccess(parties, viewer)` then decides what they may do. Everything is closed once the
deadline passes.

| Capability                        | Officer                                        | Approver                                  | PMO    |
| --------------------------------- | ---------------------------------------------- | ----------------------------------------- | ------ |
| `canEditValues`                   | Draft or Returned, before deadline             | In review at their level, before deadline | No     |
| `canEditDetails` (project, chain) | Draft or Returned, before deadline             | No                                        | No     |
| `canEditChain`                    | Only before the first submission (`round = 0`) | No                                        | No     |
| `canDecide`                       | No                                             | In review at their level, before deadline | No     |
| `canRemark`                       | Draft or Returned, before deadline             | In review at their level, before deadline | No     |
| `inThread` (sees remarks)         | Yes                                            | Yes                                       | **No** |

Identity always comes from the session, never from the client. Pages get a `null` (and render
not-found) for a worksheet that is not the viewer's on that screen; writes get `not_found`.

### 7.3 Approval levels and chains (`approval-levels.ts`)

- **Levels** (`levelRuleIssues`): 1 to 10 levels, each named (≤ 60 characters), names unique
  ignoring case. Default: Head, DD, Director. Shared by the launch form schema and the server.
- **Chains** (`chainRuleIssues`): one approver per level, never the Officer (`approver_is_self`),
  and nobody at two levels (`approver_repeated`). The repository also checks that each approver
  has an **active** account (`approver_inactive`). The picker (`searchApprovers`) only offers
  active accounts other than the Officer.
- A chain may be partly chosen while drafting; all levels are required to submit. After the first
  submission it is fixed (`approval_chain_fixed`).

### 7.4 Request status and progress (`status.ts`)

- **Completed**: there is at least one worksheet and every one is Approved or Auto-approved.
- **Overdue**: the deadline has passed and not every worksheet is approved.
- **In progress**: otherwise.
- **Progress**: approved / total, with submitted (anything not with the Officer) beside it.

### 7.5 Deadlines and dates (`deadline.ts`)

- A deadline is a calendar date that closes at **23:59:59.999 SGT** on that day
  (`deadlineAtFromDate`). SGT is a fixed UTC+8 (Singapore has no DST).
- The launch form also accepts "days from today" (`dateFromDaysFromToday`).
- **Locking is immediate**: every save, submit, decision and remark compares `now` with
  `deadline_at`. The **status change** happens on the next sweep (section 8.6).
- Display: `formatDate` → "29 October 2026"; `formatDateTime` → "13 October 2026, 4:05pm" in SGT
  (SGDS formats). Never format dates any other way in the UI.

### 7.6 Fields and values (`fields.ts`, `worksheet.ts`)

**Field rules** (`fieldRuleIssues`, shared by the template schema and the Excel import mapping):
each field is named (≤ 120 characters), names are unique ignoring case, a Dropdown has at least
one option and no duplicates (ignoring case). A template needs 1 to 100 fields. Template names are
unique ignoring case and surrounding spaces.

**Coercion** (`coerceCell`) turns typed, pasted or imported text into the stored value. It never
throws: text that does not fit is kept as text so validation can flag it.

| Type     | Accepted input                                                                             | Stored as                  |
| -------- | ------------------------------------------------------------------------------------------ | -------------------------- |
| Text     | Anything                                                                                   | String (as typed)          |
| Number   | Digits with optional thousands commas                                                      | Number                     |
| Currency | `10`, `$10`, `S$1,234.50`, `SGD 5`, `-$5`, `$-5`, `(5.00)`, `$ (5)`, accounting zero `$ -` | Number rounded to the cent |
| Date     | `2026-10-29`, `29/10/2026` (day first, Singapore convention), `29.10.2026`, `29 Oct 2026`  | `"YYYY-MM-DD"`             |
| Dropdown | Any option, ignoring case                                                                  | The option as written      |

Currency is displayed as `$1,234.50` / `-$5.00` (`formatAmount`) and exported as an Excel number
with the format `"$"#,##0.00;-"$"#,##0.00`.

**Validation** (`validateValues`): type checks always apply; `requireFilled: true` (submission)
also enforces required fields. Messages name the field, e.g. "Budget must be an amount, such as
$1,234.50". `hasValues` (at least one field filled) decides "worksheet is empty" on submit and
auto-approve vs. not-submitted at the deadline.

**Paste** (`parseClipboardGrid`) reads Excel's tab-separated clipboard, including quoted cells with
embedded tabs or newlines. The grid pastes the first row across from the focused cell; extra
columns are dropped.

### 7.7 Matching names and headers (`officer.ts`, `column-match.ts`)

Officers are matched **by name**, and spreadsheet headers to fields **by name**, both:

- ignoring case and runs of whitespace (`nameKey`, `headerKey`);
- ignoring look-alike characters (`lookAlikeText`): Unicode NFKC normalisation (accents written
  either way, full-width letters), invisible characters removed (zero-width space/joiners, word
  joiner, BOM), curly and modifier apostrophes made straight.

Consequences: two recipients with the same name cannot be pre-filled (`ambiguous`), and the
PMC column (index 0, header "PMC") is never a field.

`compareOfficers(source, selected)` returns who is `missing` (in the source, not ticked), `extra`
(ticked, not in the source) and `ambiguous`; `mismatchProblems` words them for the UI and server.

### 7.8 Spreadsheet import (`excel-import.ts`, `spreadsheet.ts`, `xlsx-lists.ts`)

**File limits**: `.xlsx` or `.csv`, at most 10 MB (checked in the browser by
`spreadsheetFileProblem`, then again on the server), at most 5,000 rows and 100 columns. The first
row must contain headers. CSV and xlsx are read into the same `SheetData` shape
(`headers`, `rows`, optional per-column `hints`).

**Column detection** (2.6, `detectColumns` / `suggestFieldType`), in order of precedence:

1. An Excel **dropdown** (data validation list) on the column → Dropdown with its choices. Sources
   supported: an inline list, a range on any sheet (hidden sheets too), or a named range. Read
   from raw sheet XML by `xlsx-lists.ts`, because exceljs would expand a whole-column rule into a
   million cells.
2. Cells formatted as **Currency or Accounting** (a number format containing `$ € £ ¥`), or values
   written as money (`$4.50`) → Currency. This works on a headers-only file too.
3. All values numeric → Number. All values dates → Date.
4. At least 4 values, at most 12 distinct, and each repeated on average → Dropdown of those values.
5. Otherwise → Text.

Headers are flagged **blank**, **duplicate** (ignoring case) or **unsupported** (Excel error, a
date or boolean, or longer than 120 characters) and must be renamed or excluded before continuing.
When the PMO switches a column to Dropdown by hand, its own distinct values become the options.

**Pre-fill from Excel** (2.7, `prefillFromSheet`): the first column is the PMC; other headers are
matched to the template's fields. Blank rows are skipped; blank cells stay blank. **The whole file
is refused** if any row has no PMC, any value does not fit its field, an Officer appears twice, or
no header matches. Unmatched headers and fields without a column are warnings only.

**Worksheet import** (6.1, `importWorksheetValues`): headers matched to fields (no PMC column
needed). Rows with an invalid value are skipped and reported ("Row 2: …", counting the header as
line 1); the **first valid row** fills the worksheet, and any further rows are reported as not
imported. Required fields are enforced only on submit.

**Group upload** (2.3, `parseGroupUpload`): columns Name, Email, Department (aliases such as
"Officer", "E-mail", "Dept" accepted). Each row needs a name and a valid email; an email repeated
in the file is reported and skipped.

### 7.9 Pre-fill from an earlier request (`copy-rows.ts`)

`mapValuesToFields` copies values from an earlier request onto the new template's fields by
**field name** (as headers are matched). Each value is re-read as text and coerced to the new
field's type; it is kept only if it validates. So `"12"` becomes `12` in a Number field, `"abc"`
in a Number field is dropped, and a Dropdown value that is no longer an option is dropped. Only
**Approved or Auto-approved** worksheets carry values; every worksheet's Officer still counts
towards the recipient match.

### 7.10 Launch preview rows (`worksheet-rows.ts`)

`worksheetRows(source, recipients)` produces the **Dataset preview**: one row per worksheet the
launch would create, with a status of `blank` (no source), `prefilled`, `no_recipient` (a source
row nobody ticked), `not_in_source` (a ticked recipient the source lacks) or `source` (before
any recipients are chosen).

## 8. Feature flows

### 8.1 Templates (Epic 1)

- **Create** (`/templates/new`): name plus columns, by hand or **Import columns from Excel**
  (`parseSpreadsheetAction` → `detectColumns` → mapping dialog). A live **Preview** renders the
  worksheet grid with a placeholder PMC; typing in it saves nothing.
- **Edit** (`/templates/[id]`): `saveTemplateAction` → `updateTemplate`, guarded by the hidden `revision`.
  The audit summary lists each change (added, removed, renamed, type changed, required changed,
  options updated, reordered).
- **Duplicate**: opens the editor with `copyFields` (fresh field ids) and a default name from
  `copyName` ("X (copy)", "X (copy 2)" …). Saved as an ordinary new template with no link back.
- **Delete**: `deleteTemplateAction` → `deleteTemplate`; the confirmation says how many requests
  used it. Requests keep their frozen copy.

### 8.2 Groups (2.3, 2.11)

The group dialog (`src/components/groups/group-dialog.tsx`) creates or edits a group from the
Groups page, or from the launch page (**+ New group**, **Edit group**). Members are picked from the
people directory (`searchPeopleAction`, which hides people already in the group), typed in as a
**new person** (name, email, optional department), or uploaded (`parseGroupFileAction`). Saving
(`createGroup` / `updateGroup`) upserts new people by email in the same transaction and refuses a
person listed twice (`group_member_repeated`). Editing a group never changes launched requests.
On the launch page, `keepTicks` keeps ticks for people still in the group and ticks new members.

### 8.3 Launching a request (2.1, 2.2, 2.7, 2.10)

The launch page (`/requests/new?start=existing|copy|blank`, with optional `template=<id>` and
`copyFrom`) is one form
(`launch-form.tsx`) in this order:

1. **Request details**: the template (chosen, or named for a copy or new template), exercise name
   (defaults to the template name), description, deadline (date or days from today), and
   **Approval levels**.
2. **Columns and preview** (for a copy or new template, editable; for "use existing", read-only).
3. **Pre-fill from**: blank worksheets, **Upload Excel** (`parsePrefillAction` → rows held in the
   browser), or an earlier request (copy preview via `getCopyPreview`). Followed by the
   **Dataset preview** (paged, searchable).
4. **Recipients**: choose one group (all members ticked), untick as needed.

**Launch request** validates the whole page, shows an `ErrorSummary`, then a confirmation dialog
("Launch collation request?"). `launchRequestAction` → `launchRequest` runs **one transaction**:

1. Load the group; resolve recipients by **member id within that group** (ids from the browser are
   never trusted: an id from another group refuses the selection).
2. Resolve the template: use the saved one, or create the new/copied one (refusing a taken name).
3. Load the pre-fill source and re-check it (`checkPrefillRows`, or `loadCopySource` with
   `mapValuesToFields`). The ticked recipients must be **exactly** the source's Officers.
4. Insert the request with a unique `req_xxxxxx` ref and the frozen fields and levels.
5. Insert one Draft submission per recipient, with their department and pre-filled values.
6. Record `request.launch` (with the pre-fill source in `details`).

Any refusal throws an `AppError` inside the transaction so nothing is saved, then is returned as a
failure. Nothing from the pre-fill file is stored except the resulting values.

**Adding Officers later** (`addOfficers`): only members of the request's own group, only before
the deadline, never someone already in the request. New worksheets start blank as Draft.

### 8.4 Officer worksheet (Epic 3)

The Officer's page (`/worksheets/[id]`) shows the request details, **Submission details**
(project, one approver per level), the **Worksheet** grid, **Approval progress** and **Remarks**.

- **Values** autosave 1.2 s after the last edit (`useWorksheetAutosave`), one save at a time,
  each naming the revision. A warning appears before leaving with unsaved changes.
- **Details** (`saveDetailsAction` → `saveSubmissionDetails`) save the project and the chain with
  the draft; chain rules are checked as people are picked.
- **Import Excel** (`parseWorksheetFileAction`) fills the grid from a file (section 7.8).
- **Submit to <level>** flushes pending saves, then `submitWorksheet` checks, in order: project and
  every approver set and valid (`submission_details_missing` with per-field errors), worksheet not
  empty (`worksheet_empty`), every value valid and every required field filled
  (`worksheet_has_issues`, cells highlighted). It then moves to In review at level 0, or back to
  the returning level for a resubmission (**Resubmit to <level>**), and records `submission.submit`
  or `submission.resubmit`.
- A **Returned** worksheet shows "Changes requested by <level>" with the returning remark.

### 8.5 Review and approval (Epic 4)

The review list (`/reviews`) shows every worksheet with the user in its chain as one card per
collation request (`requestCards`, keyed by the request's ref so two requests with one name stay
apart), in two sections:

- **Active collation requests** (deadline not passed), soonest deadline first. The section says how
  many worksheets need the user. Each card has an **Open** badge, the request's name, its **Group**
  and **Deadline** with the time left ("12 days left", "1 day left", "Due today"; red within 3
  days), and at its top right "N of M fully approved" over a short green bar. Under the header, a
  table of the user's worksheets in it fills the card (`DataTable`'s `flush` variant). Each card is
  a shadcn `Collapsible` card, open at first, closed and opened again with the chevron by its
  name; closing it clears its ticks, so a hidden worksheet is never approved.
- **Past collation requests** (deadline passed), most recent deadline first, each card closed (a
  shadcn `Collapsible` card) until opened, with a **Closed** badge and nothing to tick or approve.
  Every worksheet in them is decided (the sweep closed them, 5.1).

One search (request, officer, project, department or group) and one **Status** filter (All, Awaiting
you, With other levels, With officer, Approved) sit above both sections and apply to every card; a
card with nothing matching is hidden. There are no stat cards: the Reviews badge in the menu counts
what awaits the user. Each card's table is not paged.

Each row starts with its checkbox (when it awaits the user) and its chevron (when it is submitted),
then shows the **Officer** (with a New remark tag), the **Project**, the **Approval progress**
stepper (the Officer's step, then each level, the user's marked "(you)"), a **Status** badge said from the
approver's side (Awaiting you in orange; With <level> and With officer in grey; Approved by all and
Auto-approved in green; Not submitted in red) and when it was **Submitted**. The rules and wording live in
`reviews/_components/queue-rules.ts`.

A submitted row expands in place (`DataTable`'s `expansion`): its values, read-only, in the
worksheet grid, then, at the bottom right, **Approve** when it awaits the user (the same
confirmation as the review page, which says where it goes next) and **Open worksheet**, the review
page, where it can be edited, returned or remarked on. The expanded row stays the card's width:
a worksheet with more fields than fit scrolls sideways inside its own grid, so both buttons are
always in view.

A worksheet is **awaiting** the user when it is In review at their level before the deadline; **with
other levels** when it is In review elsewhere in the chain; **with officer** when it is a draft or
Returned. A draft is listed once its Officer names the user in its chain (the chain is saved with
the draft, and can change until the first submission), so an approver can see work coming and
nudge the Officer before the deadline auto-approves it. A draft row neither expands nor opens:
`listApproverQueue` returns its values as null (`case when review_round > 0`), and `viewerOf`
still refuses an approver until the worksheet has been submitted, so its values stay the
Officer's. Drafts never count towards the Reviews badge or the sign-in landing rule.

The review page (`/reviews/[id]`) is read-only unless it is at the user's level. Then the approver
may correct values (autosaved, audited as `submission.edit` with the fields changed, and shown as
"Last edited"), write remarks, and decide:

- **Approve and send to <next level>** / **Approve (final)**: a plain confirmation, no remark
  required. Stamps `submission_approvers.approved_at` for the level, then moves to the next level
  or to Approved.
- **Return to officer**: a dialog with a required reason, posted to the remarks thread in the same
  transaction. Status becomes Returned at this level.

`decideSubmission` re-checks the turn under a row lock and refuses with `not_your_turn`,
`status_changed` or `submission_auto_approved` (deadline passed).

**Approving several at once (4.4).** On an active request's card, each worksheet awaiting the user
has a checkbox (`DataTable`'s `selection`), and the table's header box selects every one in that
card. Once one is ticked, **Approve selected (N)** appears in the card's header; it opens a
confirmation listing each ticked worksheet in that card under where it goes next (a level, or the
PMO). Changing the search or the filter clears every tick, so a hidden worksheet is never approved.
`approveSubmissionsAction` (`worksheets.approve_many`, at most 200 ids) calls
`approveSubmissions`, which runs the same checks as `decideSubmission` (shared `decideInTx`), one
transaction per worksheet in id order (no deadlocks between approvers). A worksheet that cannot be
approved now is skipped with its code and never holds back the rest; the queue lists the skipped
ones with the reason in an orange summary. Each approval writes its own `submission.approve` audit
event with `details.bulk = true`. Returning stays one at a time, since each needs its own reason.

### 8.6 Remarks (3.3, 3.5, 4.3)

- Thread members are the Officer and every approver in the chain. **The PMO never sees remarks.**
- Whoever holds the turn may write. A remark written during the current turn is **private to its
  author** until the worksheet changes hands (submit, approve, return, deadline), when it is shared
  with the thread. `submissions.turn` goes up by 1 at each hand-over, and each remark stores the
  turn it was written in: it is shared once `remarks.turn < submissions.turn`, and always visible
  to its author. Counting turns, not comparing times, means clock skew and timestamp precision
  cannot hide or reveal a remark. `addRemark` locks the worksheet and refuses (`status_changed`)
  if the turn moved on since the permission check.
- An author may edit or delete (soft delete) their remark until their turn ends and before the
  deadline (`remark_locked` otherwise).
- **Unread indicator**: shared remarks by someone else that were shared after the user last
  opened the thread: `remarks.turn < submissions.turn` and `remarks.turn >= remark_reads.read_turn`.
  Opening the panel records the current turn as `read_turn` (`markRemarksReadAction`).
- An unsent remark draft is kept in the browser's `localStorage` per worksheet ("Draft saved on
  this browser"). Send with **⌘/Ctrl + Enter**.
- Each remark shows the author, their role ("Officer", or the approver's level name) and the time.

### 8.7 Deadline sweep (Epic 5)

`runScheduledJobs()` (`src/lib/jobs/scheduled.ts`) runs `processDueDeadlines()` and then removes
what can never be used again: sign-in failures older than 24 hours, expired sessions, and setup
links issued over 30 days ago that are used or expired.

`processDueDeadlines` loops: in its own transaction, claim one request with
`deadline_at <= now AND closed_at IS NULL` using `FOR UPDATE SKIP LOCKED`, lock its submissions,
apply `atDeadline` to each, record `submission.auto_approve` or `submission.not_submitted` (actor
"System"), and set `closed_at`. It is idempotent and safe to run concurrently. Approvals already
given in a chain stay on record (shown as "1 of 3 levels approved").

Where it runs:

| Environment                | Runner                                                                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Local dev / Docker Compose | In-app interval every `DEADLINE_SWEEP_INTERVAL_SECONDS` (default 60), started by `bootstrap()`                                   |
| Kubernetes                 | CronJob `xsemble-deadlines` running `npm run jobs:deadlines` every 5 minutes, `Asia/Singapore`; web pods set the interval to `0` |
| Manually                   | `npm run jobs:deadlines` (exits non-zero on failure)                                                                             |

### 8.8 Request tracking and Master Worksheet (2.4, 2.5, 2.8, 2.9)

- **Requests page** (`/requests`): every request with status (In progress, Completed, Overdue) and
  progress (approved / total, submitted beside it), stat cards, filters and a "⋯" menu (View,
  Download once the request is Completed, Delete).
- **Request page** (`/requests/[ref]`): facts (deadline, template, group, approval
  levels), stat cards (Recipients, Not submitted / returned, In review, Approved), and two tabs:
  **Master Worksheet** (approved lines only: PMC, Project, then fields) with **Download**, and
  **Submission Tracking** (Officer, project, department, approval stage, submitted date, status;
  filter and search). **Add officers** and **Delete** are in the header.
- **PMO worksheet view** (`/requests/[ref]/worksheets/[id]`): read-only values and approval
  progress, without remarks.
- **Download** (`GET /api/requests/[ref]/export`): PMO only; builds the sheet with
  `buildMasterSheet` and `buildXlsx`; file name `<request name>_<yyyymmdd>.xlsx` (SGT date, name
  sanitised to letters, digits, spaces, `_` and `-`); `Cache-Control: private, no-store`.

### 8.9 Accounts (Epic 7)

The super admin's **Accounts** page lists everyone in the people directory with their account, if
any:

- **New account**: name and email → a **pending** account and a one-time **setup link** (72 hours)
  shown once for the admin to copy and pass on. An email already in the directory is refused with
  `email_in_directory`: activate that person instead.
- **Activate account**: for a person who came from a group upload and has no account yet.
- **Reset link**: a new one-time link (purpose `reset`); earlier unused links for the account are
  invalidated. Not for a disabled account, and not for the super admin (use the CLI).
- **Disable / Enable account**: a disabled account cannot sign in, and its sessions stop working
  (`findSessionUser` requires `active`). The super admin cannot be disabled.
- **PMO** switch: grant or remove the PMO role (never for the super admin).

## 9. Routes, actions and endpoints

### 9.1 Pages

| Path                                              | Who              | Purpose                                                                  |
| ------------------------------------------------- | ---------------- | ------------------------------------------------------------------------ |
| `/`                                               | Signed in        | Redirects to the user's home (`homeFor`)                                 |
| `/login`                                          | Public           | Sign in (`?setup=done` after setting a password)                         |
| `/setup/[token]`                                  | Public           | Set a password from a setup or reset link                                |
| `/requests`                                       | PMO              | Collation Requests list; **New Request** menu                            |
| `/requests/new`                                   | PMO              | Launch page (`start=existing\|copy\|blank`, `template=<id>`, `copyFrom`) |
| `/requests/[ref]`                                 | PMO              | Request detail: Master Worksheet and Submissions tabs                    |
| `/requests/[ref]/worksheets/[id]`                 | PMO              | One worksheet, read-only, no remarks                                     |
| `/templates`, `/templates/new`, `/templates/[id]` | PMO              | Template library, create, edit                                           |
| `/groups`                                         | PMO              | Groups                                                                   |
| `/worksheets`, `/worksheets/[id]`                 | Officer          | Inbox and worksheet                                                      |
| `/reviews`, `/reviews/[id]`                       | Approver         | Review queue and review page                                             |
| `/audit`                                          | PMO, super admin | Audit history (PMO does not see account events)                          |
| `/admin/accounts`                                 | Super admin      | Accounts                                                                 |
| `/account/password`                               | Signed in        | Change your own password                                                 |

**Home and navigation** (`src/lib/auth/nav.ts`): a PMO lands on Requests; the super admin on
Accounts; anyone with worksheets to review on Reviews (even with worksheets of their own);
everyone else on Worksheets. The header shows Requests, Templates, Groups for a PMO; Worksheets
and Reviews for everyone who is not PMO or super admin (and for a PMO or super admin once they
apply), with Reviews first for approvers; Accounts for the super admin; Audit for PMO and super
admin. Badges: Worksheets counts Returned worksheets before their deadline; Reviews counts
worksheets awaiting the user's decision. The user menu lists the person's roles.

`(app)/` has its own `error.tsx`, `not-found.tsx`, `forbidden.tsx` and `loading.tsx`, so the
header stays on those pages.

### 9.2 Server Actions

| Action                                   | Auth                          | Does                                                                           |
| ---------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------ |
| `auth.login`                             | public                        | Sign in (form action)                                                          |
| `logoutAction`                           | signed in                     | Sign out                                                                       |
| `auth.change_password`                   | signed in                     | Change password; signs out other sessions                                      |
| `auth.complete_setup`                    | public                        | Set password from a link                                                       |
| `accounts.create`                        | super admin                   | New account or activate a person; returns setup link                           |
| `accounts.reset_link`                    | super admin                   | Issue a reset link                                                             |
| `accounts.set_disabled`                  | super admin                   | Disable or enable                                                              |
| `accounts.set_pmo`                       | super admin                   | Grant or remove PMO                                                            |
| `groups.create` / `.update` / `.delete`  | PMO                           | Group writes                                                                   |
| `groups.parse_file`                      | PMO                           | Read a group upload                                                            |
| `searchPeopleAction`                     | PMO                           | People picker search                                                           |
| `templates.save` / `.delete`             | PMO                           | Template writes                                                                |
| `templates.parse_spreadsheet`            | PMO                           | Read an Excel file for column import                                           |
| `requests.launch`                        | PMO                           | Launch                                                                         |
| `requests.add_officers`                  | PMO                           | Add Officers after launch                                                      |
| `requests.delete`                        | PMO                           | Delete a request                                                               |
| `requests.parse_prefill`                 | PMO                           | Read a pre-fill file against a template                                        |
| `worksheets.save_values`                 | signed in (access re-checked) | Autosave values                                                                |
| `worksheets.save_details`                | signed in (Officer)           | Project and chain                                                              |
| `worksheets.submit`                      | signed in (Officer)           | Submit / resubmit                                                              |
| `worksheets.decide`                      | signed in (approver)          | Approve or return                                                              |
| `worksheets.approve_many`                | signed in (approver)          | Approve several from the review queue; skips any that changed, with the reason |
| `worksheets.parse_file`                  | signed in                     | Read a worksheet import file                                                   |
| `searchApproversAction`                  | signed in                     | Approver picker search                                                         |
| `remarks.add` / `.update` / `.mark_read` | signed in (thread member)     | Remarks                                                                        |

### 9.3 Route Handlers

| Endpoint                         | Auth | Response                                                            |
| -------------------------------- | ---- | ------------------------------------------------------------------- |
| `GET /api/health`                | none | `{"status":"ok"}`; liveness, never touches the database             |
| `GET /api/health/ready`          | none | `{"status":"ok"}`, or 503 problem details when the database is down |
| `GET /api/requests/[ref]/export` | PMO  | The Master Worksheet `.xlsx`, or RFC 9457 problem details           |

## 10. Authentication and security

**Sign-in (7.1)**

- Email (from the people directory) and password. Passwords are hashed with **argon2id**
  (memory 19,456 KiB, time cost 2, parallelism 1; OWASP minimums), minimum 12 and maximum 256
  characters. The super admin's env-var password is exempt from the minimum, for local testing.
- **One reply for every refusal**: an unknown email, a wrong password, and a locked, disabled or
  pending account all get "The email or password is not correct. Check them and try again.", after
  the same work (a dummy hash is verified when there is no account), so neither the reply nor its
  timing reveals whether an account exists.
- **Per-IP rate limit**: 20 failures in 15 minutes per client IP → `rate_limited`. Only failures
  are stored (`login_attempts.ip`, an `inet`); a successful sign-in is recorded in the audit history. The IP is the
  `X-Forwarded-For` entry `TRUSTED_PROXY_COUNT` places from the right (never the leftmost, which a
  client can forge). If the header is too short, the per-IP limit is skipped with a warning.
- **Per-account lockout**: 5 consecutive wrong passwords lock the account for 15 minutes
  (audited as `account.locked`).
- The email is kept after a refused sign-in; the password never is.

**Sessions**

- A 256-bit random token in an **httpOnly**, `SameSite=Lax` cookie `xs_session` (Secure in
  production over HTTPS). Only `sha256(token)` is stored. Fixed 12-hour lifetime.
- Signing in deletes any session the browser already had. Setting a password from a link deletes
  all of that user's sessions and signs the browser out. Changing a password deletes every other
  session.
- A session is only valid while the account is `active`.
- Expired sessions are deleted by the scheduled job (8.7).

**Setup links (7.2, 7.3)**

- 256-bit tokens stored hashed, valid 72 hours, single use (consumed atomically). Issuing a new
  link invalidates earlier unused ones, so an account has at most one open link (the database
  refuses a second, `setup_tokens_one_open_uq`). A link for a disabled account does not work.
  Links that are used or expired are deleted 30 days after they were issued (8.7).
- `npm run admin:reset-password` prints a reset link for the super admin (run on the server).

**Authorisation**: DAL guards (`requireUser`, `requirePmo`, `requireSuperAdmin`) on every page and
action; worksheet access from `access.ts`; client-supplied ids are always re-resolved server-side
(recipients by group membership, worksheets by party).

**Other controls**: Server Actions carry Next.js's built-in origin checks (CSRF); Zod validates
every input; logs redact passwords, hashes, tokens and cookies, and never include request URLs
(setup links carry tokens in the path); unexpected errors never show internal details.

**Hard rules**: never run destructive database commands or the seed against anything but local
(`seed` refuses non-local hosts); never commit secrets or put them in `NEXT_PUBLIC_*`; never trust
client-provided ids or roles; never weaken auth, CSRF or validation to make something work.

## 11. Error handling

One failure contract runs from the database to the screen. Start with
`src/lib/errors/catalog.ts`.

**The catalog.** Every expected failure is a `code` in `ERRORS`, with a coarse `kind` and its
message written once (some take parameters). Copy follows the Singapore Government Design System
(SGDS) writing guide and Digital Service Standards: say what happened, then what to do; no blame,
no jargon; full sentences; no contractions; no "please". `errors.test.ts` checks every message and
`src/lib/copy.test.ts` checks UI text.

**Kinds decide behaviour** (`present.ts`):

| Kind                  | HTTP | UI behaviour                                               |
| --------------------- | ---- | ---------------------------------------------------------- |
| `invalid_input`       | 422  | Shown in the form (with `inline: true`), otherwise a toast |
| `already_exists`      | 409  | Shown in the form                                          |
| `conflict`            | 409  | Persistent toast with **Reload**                           |
| `precondition_failed` | 409  | Toast, then the page's server data is refreshed            |
| `not_found`           | 404  | Toast, then refresh                                        |
| `unauthenticated`     | 401  | Go to sign-in                                              |
| `forbidden`           | 403  | Toast                                                      |
| `rate_limited`        | 429  | Toast                                                      |
| `unavailable`         | 503  | Persistent toast                                           |
| `unexpected`          | 500  | Persistent toast with a reference (e.g. `7KQ2M-X9D4T`)     |

**Code groups** in the catalog: general; signing in; spreadsheets (`file_too_large`,
`file_type_unsupported`, `sheet_too_many_rows` …); accounts; groups; templates; launching
(`recipients_not_in_group`, `prefill_rejected` …); worksheets (`worksheet_stale`,
`not_your_turn`, `worksheet_has_issues` …); review (`return_needs_remark` …); remarks.

**Layers:**

- **Repositories** return `{ ok: true, … } | ActionFailure` via `failure(code, { field?, params?,
fieldErrors? })`. They throw `AppError` only inside a transaction that must roll back, and catch
  it at the transaction's edge. They import only `errors/app-error`, `errors/catalog` and
  `errors/result`.
- **Server Actions** are `defineAction({ name, auth, input }, handler)`, or `defineFormAction` for
  native forms (returns `FormState` and the `keep` values, never passwords). Both check the caller,
  parse with Zod, let `redirect()` / `notFound()` / `forbidden()` through, and turn anything
  unexpected into an `unexpected` failure logged with a reference.
- **Route Handlers** answer with RFC 9457 problem details (`problemResponse`,
  `problemFromError`): `type: about:blank`, `title`, `status`, `detail`, `code`, optional `ref`
  and `errors` with JSON Pointers.
- **UI**: `useServerAction().run` presents failures by kind; forms pass `inline: true` and
  `setServerErrors(form.setError, failure)`; `report(failure)` is for calls made outside `run`
  (autosave); `callAction` turns a thrown call into a failure (`connection_failed` when offline).
- **Pages**: `error.tsx` boundaries use `ErrorFallback` with `retry()` and show the error's
  `digest` as the reference. `instrumentation.ts` logs every server error with that digest.

## 12. UI conventions

These are summarised from `CLAUDE.md`, which is authoritative.

- **Server Components by default**; `"use client"` only for interactivity.
- **shadcn first**: search the registry (`npx shadcn search @shadcn`) and add components with the
  CLI. Never hand-edit or delete `src/components/ui/`. Base UI uses the `render` prop, not
  `asChild`.
- **The worksheet grid** (`src/components/worksheet/worksheet-grid.tsx`) is the only custom
  component: a thin layer on the shadcn Table with Excel-style column letters, a locked PMC column,
  Tab between cells, Enter/Tab/blur to commit, Escape to cancel, and multi-cell paste.
- **Tables**: always `DataTable` (+ `DataTableToolbar`, `filterBy`, `filtersFrom`); row actions in
  a "⋯" `RowActionsMenu`; `PaginationBar` for footers. With `selection`, a leading shadcn
  `Checkbox` column selects the rows the caller allows (`canSelect`), with a header box for every
  visible selectable row; the selection is the caller's state. With `expansion` (TanStack's
  row-expanding feature), a chevron button after the checkbox (`aria-expanded`, `aria-controls`)
  opens a full-width row, tinted like its row, under the rows the caller allows (`canExpand`) with
  the caller's content; a click elsewhere on such a row does the same. That content is exactly as
  wide as the table's visible area and pinned to its left edge (the frame is a CSS size container,
  the content `sticky` at `100cqw` less the cell padding), so wide content such as a worksheet grid
  scrolls inside its own frame: opening a row never widens the table, and the content's buttons
  stay in view when the table scrolls sideways. `variant="flush"` is for a
  table that fills a shadcn `Card`: no frame of its own, small uppercase headings, and outer cells
  padded to the card's spacing. A list split into groups (the review list's cards, active and past
  alike built on one collapsible card frame) is one
  `DataTable` per group, not one grouped table.
- **Forms**: interactive forms use React Hook Form + `zodResolver` with the schema shared with the
  action (`src/lib/schemas/`); simple server-decided forms (sign-in, setup, change password) use
  native `<form action>` + `useActionState`. Check on submit, never while typing; never disable
  submit to prevent submitting; `ErrorSummary` at the top listing every problem, `FieldError` and
  `aria-invalid` on each field, focus to the first problem (DSS WU-10, WU-11).
- **Shared pieces**: `ErrorSummary`, `FormErrors`, `ActionBar`, `ConfirmDialog`, `SearchInput`,
  `FilterSelect`, `DatePicker`, `FileUploadButton` / `SpreadsheetUploadButton`, `MessagePage`,
  `KeyValueList` / `FactList` for label–value pairs (never an unlabelled "a · b · c" line),
  `MemberChecklist`, `ItemList`, `common/tone.tsx` for every status colour.
- **Typography and colour**: Geist only (`font-sans`; `Kbd` is the only monospace), Tailwind's
  type scale, theme tokens only (`primary`, `muted-foreground`, `destructive`, `success`,
  `warning`). `src/lib/styles.test.ts` fails the build on raw palette classes, arbitrary text
  sizes or `font-mono`.
- **Placement**: a component used by one route segment goes in that segment's `_components/`; one
  used by several goes in `src/components/<feature>/`. Routes never import from another route's
  folder.
- **Calling actions**: always `useServerAction()`; never hand-roll `useTransition` + toast +
  `router.refresh()`.

## 13. Audit history

Every workflow and account transition is recorded in `audit_events` in the same transaction as the
change (7.4). The Audit page shows them newest first, searchable by summary or person, filterable
by type, and paged. **The PMO sees templates, groups, requests and submissions; only the super
admin also sees account events.**

| Entity type  | Actions                                                                                                                                                                                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `template`   | `template.create`, `template.update` (lists the changes), `template.delete`                                                                                                                                                                                          |
| `group`      | `group.create`, `group.update`, `group.delete`                                                                                                                                                                                                                       |
| `request`    | `request.launch` (template, group, levels, pre-fill source), `request.add_officers`, `request.delete`                                                                                                                                                                |
| `submission` | `submission.submit`, `submission.resubmit`, `submission.edit` (approver corrections, with fields), `submission.approve`, `submission.return`, `submission.auto_approve`, `submission.not_submitted`                                                                  |
| `account`    | `account.bootstrap`, `account.create`, `account.activate`, `account.reset_link`, `account.password_set`, `account.disable`, `account.enable`, `account.grant_pmo`, `account.revoke_pmo`, `account.login`, `account.login_failed`, `account.locked`, `account.logout` |

System actions (the sweep, lockouts) have no actor user and the label "System". `entity_type` is
the database enum `audit_entity` (`AUDIT_ENTITY_TYPES` in `src/lib/domain/audit.ts`); `action` is
text, kept to these values by the `AuditAction` type, so a new action needs no migration.

## 14. Configuration

All environment variables are validated at startup by `src/env.ts` (t3-env + Zod). Keep
`.env.sample` in sync when adding one. Never read `process.env` directly elsewhere.

| Variable                          | Default                 | Purpose                                                                                   |
| --------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------- |
| `DATABASE_URL`                    | (required)              | Postgres connection string                                                                |
| `DATABASE_POOL_MAX`               | `10`                    | Connection pool size (1–100)                                                              |
| `APP_URL`                         | `http://localhost:3000` | Public base URL, used in setup links; `https://` turns on Secure cookies in production    |
| `SUPER_ADMIN_NAME`                | "Super admin"           | First-boot super admin's name                                                             |
| `SUPER_ADMIN_EMAIL`               | (none)                  | First-boot super admin's email (sign-in)                                                  |
| `SUPER_ADMIN_PASSWORD`            | (none)                  | First-boot super admin's password (exempt from the 12-character minimum)                  |
| `DEADLINE_SWEEP_INTERVAL_SECONDS` | `60`                    | In-app sweep interval; `0` disables it (Kubernetes)                                       |
| `TRUSTED_PROXY_COUNT`             | `1`                     | Proxies appending to `X-Forwarded-For` (1 with one ingress, 2 with a load balancer too)   |
| `LOG_LEVEL`                       | `info`                  | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`                            |
| `SKIP_ENV_VALIDATION`             | (unset)                 | `true` skips validation (not normally needed; the Docker build sets placeholders instead) |
| `SEED_PASSWORD`                   | (unset)                 | Seed only, required by it: every demo account's password (at least 12 characters)         |

The super admin is created **once**, on first boot, if none exists (`ensureSuperAdmin` in
`src/lib/bootstrap.ts`); the database allows only one (`users_one_super_admin_uq`). Changing the variables later has no effect; use the Accounts page or the
reset CLI.

## 15. Development workflow

```bash
nvm use                 # Node 26
npm install
cp .env.sample .env     # set SUPER_ADMIN_* inside
npm run dev:local       # Postgres in Docker (127.0.0.1:5434) + migrate + next dev on :3000
```

Demo data: `npm run dev:seeded` resets the local database, seeds it and starts the dev server.
Seeded accounts and the demo script are in [`DEMO.md`](DEMO.md). New to the code? Follow the
reading roadmap in [`ONBOARDING.md`](ONBOARDING.md).

| Command                             | What it does                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------- |
| `npm run check`                     | typecheck + lint + format check + tests. **Run before finishing any change.**         |
| `npm test` / `test:watch`           | Vitest                                                                                |
| `npx vitest run <file> -t "<name>"` | One test                                                                              |
| `npm run format`                    | Prettier (with Tailwind class sorting)                                                |
| `npm run drizzle:generate`          | Generate a migration from `schema.ts`                                                 |
| `npm run schema:dbml`               | Write `docs/schema.dbml`, the schema as DBML for an ER diagram                        |
| `npm run drizzle:check`             | Validate migration history                                                            |
| `npm run drizzle:studio`            | Browse the database                                                                   |
| `npm run migrate`                   | Apply pending migrations to `DATABASE_URL`                                            |
| `npm run vercel-build`              | Vercel's build: `next build`, then migrations on production deploys only (§17.4)      |
| `npm run db:up` / `db:down`         | Start / stop the Docker Postgres                                                      |
| `npm run db:reset`                  | Reset the local database                                                              |
| `npm run seed`                      | Demo data, local database only                                                        |
| `npm run jobs:deadlines`            | Run the scheduled jobs once                                                           |
| `npm run admin:reset-password`      | Print a super admin reset link                                                        |
| `npm run build`                     | Production build (`output: "standalone"`; run with `node .next/standalone/server.js`) |

**Git**: contributors and agents never commit, push, stage, merge, rebase or tag unless the user
explicitly asks in that message (see `CLAUDE.md`).

## 16. Testing

- **Runner**: Vitest (`vitest.config.mts`), Node environment, `src/**/*.test.ts`. `server-only` is
  stubbed for tests.
- **Database tests** use `createTestDb()` (`src/test/db.ts`): an in-process PGlite with the real
  migrations applied, wired in with `setDbForTests`. No Docker needed.
- **What is covered**:
  - Pure domain rules: review cycle, access matrix, approval levels, currency, column matching,
    look-alike names, pre-fill rows, worksheet import and rows, group ticks.
  - The workflow end to end against a real database (`src/repositories/workflow.test.ts`): launch,
    pre-fill, submit, approve level by level, approve several at once (skipped worksheets and
    their reasons), return and resume, approver edits, remarks visibility, deadline sweep, deletes.
  - Migrations that transform data (`src/db/migrations.test.ts`), and every constraint the
    database enforces (`src/db/constraints.test.ts`, see 6.5).
  - Infrastructure: `defineAction`, error catalog wording, presentation by kind, form error
    mapping, schemas, client IP, navigation, spreadsheet reading, Excel dropdown lists.
  - Copy and style guards: `copy.test.ts` (no contractions or "please" in UI text) and
    `styles.test.ts` (theme tokens, type scale, no `font-mono`).
- **Manual testing**: [`TEST-PLAN.md`](TEST-PLAN.md) walks through the approval flow on the
  seeded data, role by role and stage by stage. Sample files are
  in [`sample-data/`](sample-data/README.md).

## 17. Deployment and operations

### 17.1 Images

The multi-stage `Dockerfile` (Node 26 Alpine) builds two targets from the same commit:

| Target   | Contents                                         | Default command              | User |
| -------- | ------------------------------------------------ | ---------------------------- | ---- |
| `runner` | Next.js standalone server, static assets, public | `node server.js` (port 3000) | 1001 |
| `tools`  | `node_modules`, `src`, `scripts`, `drizzle`      | `npm run migrate`            | 1000 |

The build sets placeholder `DATABASE_URL` and `APP_URL` so env validation passes; real values are
supplied at runtime. Deploy both images with the same tag so migrations and the CronJob never run
code from a different release.

### 17.2 Docker Compose

```bash
SUPER_ADMIN_NAME='Your Name' SUPER_ADMIN_EMAIL=you@example.gov.sg \
SUPER_ADMIN_PASSWORD='choose-a-strong-one' docker compose --profile app up --build
```

Services: `db` (Postgres 17, volume `pgdata`, loopback port 5434), `migrate` (one-shot), `app`
(waits for `migrate`, health-checked on `/api/health/ready`, runs the sweep in-process).

### 17.3 Kubernetes (Nutanix, on premises)

Manifests live in the separate infra repo. The app is **stateless**: no file storage, no shared
volume; every replica reads and writes only Postgres.

| Workload         | Image    | Command                  | Notes                                                                                                 |
| ---------------- | -------- | ------------------------ | ----------------------------------------------------------------------------------------------------- |
| Web Deployment   | `runner` | (default)                | Port 3000. Liveness `/api/health`, readiness `/api/health/ready`. `DEADLINE_SWEEP_INTERVAL_SECONDS=0` |
| Migrate Job      | `tools`  | `npm run migrate`        | Once per release, finished before the web rollout                                                     |
| Deadline CronJob | `tools`  | `npm run jobs:deadlines` | Every 5 minutes, `timeZone: Asia/Singapore`, `concurrencyPolicy: Forbid`                              |

- Non-secret settings in a ConfigMap; `DATABASE_URL` and `SUPER_ADMIN_*` in a Secret.
- Both images run as numeric non-root users, so `runAsNonRoot` works. The web pod can use
  `readOnlyRootFilesystem` if `/app/.next/cache` and `/tmp` are writable (`emptyDir`).
- The ingress must allow request bodies of at least 12 MB.
- For correct sign-in rate limiting, give the ingress controller's Service
  `externalTrafficPolicy: Local` (or enable the PROXY protocol), and set `TRUSTED_PROXY_COUNT` to
  the number of proxies that append to `X-Forwarded-For`.

### 17.4 Current hosting note

At the time of writing, xSemble is hosted on Vercel while the on-premises Kubernetes target is
prepared. On Vercel nothing runs the deadline sweep (the in-app interval does not survive
serverless functions, and no Vercel Cron is configured): worksheets still **lock** at the deadline,
but their status does not change to Auto-approved or Not submitted until a sweep runs; that gap
closes on Kubernetes, where the CronJob handles it.

**Migrations run on each Vercel production deploy.** Vercel builds with `npm run vercel-build`
(`next build`, then `scripts/deploy-migrate.ts`), which applies pending migrations to the
production `DATABASE_URL` only when `VERCEL_ENV` is `production`; preview deploys skip them, so an
unmerged branch never changes the production schema. The build comes first, so a failed build
leaves the database alone; a failed migration is rolled back and fails the deploy, so the previous
version keeps serving. Between the migration and Vercel switching traffic, the old version briefly
runs against the new schema, so a migration that drops columns the old code reads can cause a
few seconds of errors. Back up the database before deploying a migration that drops or deletes
data. The Docker image and Kubernetes are unaffected: there the Migrate Job runs `npm run migrate`.

### 17.5 Logging and monitoring

- Logs are JSON lines on stdout (pino), with ISO timestamps and level names, ready for a
  Kubernetes log collector. Credentials are redacted.
- Unexpected failures log `{ err, ref }`; the user sees the same reference, so support can match a
  report to its log entry. Page errors log the Next.js `digest`, shown on the error page.
- The sweep logs a summary (`requests`, `autoApproved`, `notSubmitted`) at `info` when it closed
  something, `debug` otherwise.
- Probes: liveness never touches the database (an outage makes pods unready rather than
  restarting them); readiness runs `select 1`.

### 17.6 Runbook

| Situation                                           | Action                                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Super admin lost their password                     | Run `npm run admin:reset-password` on the server (tools image) and open the printed link                |
| A user lost their password                          | Super admin: Accounts → "⋯" → **Reset link**, pass the link on                                          |
| A user is locked out                                | Wait 15 minutes, or issue a reset link (setting a password clears the lock)                             |
| "No super admin yet" warning on boot                | Set `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` and restart                                          |
| "Bootstrap failed. Has `npm run migrate` been run?" | Apply migrations                                                                                        |
| Statuses not changing after a deadline              | Check the CronJob (or that `DEADLINE_SWEEP_INTERVAL_SECONDS > 0` locally); run `npm run jobs:deadlines` |
| "No client IP in X-Forwarded-For" warning           | Fix `TRUSTED_PROXY_COUNT` and the ingress traffic policy                                                |
| A user reports an error reference                   | Search the logs for the reference (`ref`) or digest                                                     |

## 18. Extending xSemble

**Adding a field type**: add it to `FIELD_TYPES` and `FIELD_TYPE_LABELS` (`fields.ts`); handle it
in `coerceCell`, `validateValues` and `cellText` (`worksheet.ts`); in `suggestFieldType` if Excel
import should detect it; in `CellEditor` and `FieldValue` for the grid; in `buildMasterSheet` for
export. Values are JSON, so no migration is needed unless existing data changes.

**Adding a workflow transition**: add it to `review.ts` as a pure function with tests; apply it in
a repository inside a transaction with a row lock and a revision bump; record an audit event; add
error codes to the catalog; update `access.ts` if who may act changes; update `levelSteps` and
`stageSummary` (and `stepperSteps` if the Submitted step changes), and the review queue's
`queueStatus` and `matchesStatus` (`queue-rules.ts`).

**Adding an error**: add a code to `ERRORS` with the right kind and SGDS-compliant wording; run the
tests.

**Adding a page**: a Server Component in `src/app/(app)/…` that reads through a `src/data/`
function guarded by the DAL; add it to `navItemsFor` if it belongs in the header.

**Changing the schema**: edit `src/db/schema.ts`, `npm run drizzle:generate`, review the SQL, add a
migration test if data is transformed, and `npm run migrate`. Regenerate `docs/schema.dbml` with
`npm run schema:dbml`, and update the diagram in §6.1 if a relationship changed.

**Changing behaviour**: update the relevant story in Part B first; tick acceptance criteria only
once they are implemented and verified in code.

---

# Part B: Requirements

The user stories below are the single source of truth for what xSemble must do. Each acceptance
criterion is ticked only once it is implemented and verified in code. Platform, workflow and data
rules live inside the stories they apply to. Use shadcn/ui components and patterns wherever
possible and keep custom components to a minimum; the worksheet grid (3.2) is the only custom
component.

## Epic 1: Template Management

**Primary persona: PMO**

### 1.1 Choose how to create a template

> **As a PMO,** I want to choose whether to use an existing template as it is, copy one, or start from blank when I create a collation request, so that I can use the most efficient setup method for each collation exercise.

**Acceptance criteria**

- [x] Select **New Request** from the Collation Requests page.
- [x] Choose **Use existing template**, **Copy existing template** or **Start from blank**.
- [x] **Use existing template** goes to the launch page with the chosen template unchanged.
- [x] **Copy existing template** goes to the launch page with an editable copy of the chosen template.
- [x] **Start from blank** goes to the launch page with a new template to design, by hand or from an Excel file's headers.
- [x] All three happen on one launch page. A new or copied template is saved only when the request launches, so leaving the page saves nothing.
- [x] A template can also be created on its own from the template library. That flow is columns only: by hand, or from an Excel file's headers.

### 1.2 Create a template from blank

> **As a PMO,** I want to create a template from a blank workspace, so that I can design a new data structure without inheriting fields from an existing template.

**Acceptance criteria**

- [x] Enter a unique template name.
- [x] Start with an empty template workspace.
- [x] Add one or more fields.
- [x] Define the name or label for each field.
- [x] Select a field type: Text, Number, Currency, Date or Dropdown.
- [x] Configure field-specific settings, such as allowed values for Dropdown fields.
- [x] Mark each field as required or optional.
- [x] Reorder fields before saving.
- [x] Remove fields before saving.
- [x] Preview the template before saving.
- [x] Prevent saving when the template name is missing.
- [x] Prevent saving when there are no fields.
- [x] Save the template and display it in the template library.

### 1.3 Configure the input type for each field

> **As a PMO,** I want to configure the input type for each field in the template, so that Officers enter information in the appropriate format and the collected data is consistent.

**Acceptance criteria**

- [x] Configure each field independently.
- [x] Select an input type for each field: Text, Number, Currency, Date or Dropdown. There is no File Upload type: the app stores no files, only values (existing File Upload columns became Text columns holding the file name).
- [x] A Currency field holds an amount in Singapore dollars. Officers can type or paste `10`, `$10`, `S$1,234.50`, `SGD 5` or an accounting negative such as `(5.00)`. It is kept to the cent and shown as `$10.00` in the worksheet, the Master Worksheet and the downloaded file, where it stays a number.
- [x] For a Dropdown field, add, edit, reorder and remove the selectable options.
- [x] Mark each field as required or optional.
- [x] Preview how each configured field will appear to the Officer.
- [x] Start every worksheet with a built-in PMC column before the template's fields: the Officer's name, filled in and locked. It isn't a template field and can't be removed.
- [x] Prevent saving when a Dropdown field has no selectable options.
- [x] Retain the configured input type and settings when the template is saved, duplicated or used to launch a request.

### 1.4 Create a template from an existing template

> **As a PMO,** I want to start from an existing template, so that I can reuse a suitable structure and reduce repeated setup work.

**Acceptance criteria**

- [x] Search or browse the template library.
- [x] View the template name and a summary of its fields before selecting it.
- [x] Select one existing template as the starting point.
- [x] Create a separate editable copy without changing the original template.
- [x] Copy all existing fields, field types, required settings, allowed values and field order.
- [x] Enter or confirm a name for the new template.
- [x] Save the new template as a standalone template: it shows and keeps no link to the template it was copied from.
- [x] Add, edit, reorder or remove copied fields before saving.
- [x] Save the new template as a separate item in the template library.
- [x] Keep the source template unchanged after the new template is saved.

### 1.5 Edit a saved template

> **As a PMO,** I want to edit a saved template, so that it remains relevant for future collation requests.

**Acceptance criteria**

- [x] Open a template from the template library.
- [x] Edit the template name.
- [x] Add, remove and reorder fields.
- [x] Update field names, field types, required settings and allowed values.
- [x] Preview the updated template before saving.
- [x] Save changes for future requests.
- [x] Do not change worksheets in requests that were already launched: a launched request keeps a frozen copy of the template's name and fields as they were at launch.
- [x] Record the update in the audit history.

### 1.6 Duplicate a template

> **As a PMO,** I want to duplicate a template directly from the template library, so that I can quickly prepare a similar template.

**Acceptance criteria**

- [x] Select **Duplicate** for an existing template.
- [x] Create a separate copy containing all fields and settings from the original.
- [x] Generate a distinguishable default name for the copied template.
- [x] Allow the copied template name to be edited.
- [x] Allow copied fields to be edited before saving.
- [x] Save the copy as a separate template.
- [x] Keep the original template unchanged.

### 1.7 Delete a template

> **As a PMO,** I want to delete a template I no longer need, so that the template library stays relevant.

**Acceptance criteria**

- [x] Select **Delete** from a template's "⋯" menu on the Templates page, or from the template's own page.
- [x] Delete only after a confirmation that says how many requests were launched with it, and that this cannot be undone.
- [x] Keep every request launched with it unchanged: its worksheets and its frozen copy of the template (1.5).
- [x] Record the deletion in the audit history.

---

## Epic 2: Collation Request Management

**Primary persona: PMO**

### 2.1 Launch a collation request

> **As a PMO,** I want to launch a collation request from a saved template or immediately after creating a template, so that Officers can provide the requested information.

**Acceptance criteria**

- [x] Launch a request from the selected template's action menu, or from **New Request**.
- [x] Launch with a saved template as it is, an edited copy of one, or a new template, all on the launch page.
- [x] Do it on one page, in this order: **Request details** (the template, chosen or named, then the exercise name, description and deadline), the template's columns and preview, then the pre-fill with a preview of the worksheets, then the recipients.
- [x] Save a new or copied template together with the request in one step. If the launch is refused, no template is saved.
- [x] Check the page when the PMO clicks **Launch request**, and show its problems in a summary at the top and a message at each field. A new or copied template's name already used by another template (ignoring case) is one of them. The launch checks again, and a refusal about a field goes back to that field.
- [x] Preselect the chosen template for the request.
- [x] Default the exercise name to the template name.
- [x] Allow the exercise name to be edited.
- [x] Send the request to one group: choose the group (everyone in it is ticked), then untick anyone who should not receive the request. Only the PMO chooses the recipients; a pre-fill never changes them. **Edit group** next to **New group** opens the chosen group in the 2.11 dialog without leaving the page; ticks stay with the people still in it, and new members are ticked. The request records the group, and each recipient gets one worksheet. Each Officer chooses their worksheet's project and approvers themselves (3.4).
- [x] Set the submission deadline as a calendar date that closes at 23:59 SGT, with "days from today" as an input shortcut.
- [x] Set the request's approval levels in **Request details**: Head, DD and Director by default; rename, add (up to 10), reorder or remove them, keeping at least one, with names unique ignoring case. The request keeps a frozen copy of them, like its template fields, and the confirmation lists them.
- [x] Add more members of the request's own group after launch, before the deadline. New worksheets start as Draft with the same deadline. An Officer already in the request can't be added again.
- [x] Review the worksheet, request details and every assigned worksheet before launch.
- [x] Prevent launch when required request details or assignments are incomplete.
- [x] Launch the request and make it available to the assigned Officers.

### 2.2 Preview a collation request before launch

> **As a PMO,** I want to preview my collation request before launching it, so that I can verify the request details, worksheet fields and assignments before Officers receive it.

**Acceptance criteria**

- [x] Preview the worksheet from the Officer's perspective, always in view beneath the request details and the template's columns. A saved template's preview is read-only; a template being designed can be tried out in its preview, but nothing typed there is saved and nothing can be submitted.
- [x] See which fields are required or optional and any configured dropdown values.
- [x] Below the pre-fill, see every worksheet the launch would create as one row each (**Dataset preview**): its PMC (the Officer), pre-fill status and starting values, one column per field. Before any recipients are chosen it shows the pre-fill's own rows. The table is paged and searchable.
- [x] With no pre-fill, show each recipient's blank worksheet. With a pre-fill source, show its values and flag a source row for someone who isn't a recipient, or a recipient the source lacks.
- [x] Edit any part of the page before launching without losing anything else entered.
- [x] Prevent launch when required request details or assignments are incomplete, and clearly identify what must be corrected.
- [x] Launch the collation request when all required information is complete, after a confirmation.

### 2.3 Create a new group

> **As a PMO,** I want to create a new group while setting up a collation request, so that I can organise Officers and assign the request to the appropriate group.

**Acceptance criteria**

- [x] Select **+ New group** while launching a collation request (in the recipients card), or from the Groups page.
- [x] Enter a unique group name.
- [x] Add one or more Officers to the group.
- [x] Identify every person by a required email. Someone not yet in the people directory (the app's own people table) is created from the name and email given, and gets a people record straight away but no account until the super admin activates one (7.2).
- [x] List each Officer once in a group: the person search doesn't offer people already in it. A group holds no projects or approvers: each Officer chooses those on their own worksheet (3.4).
- [x] Allow bulk upload from a spreadsheet with the columns Name, Email and Department, and report rows that break these rules, including a missing or invalid email or an Officer listed twice.
- [x] Prevent saving when the group name is blank or already exists.
- [x] Prevent saving when the group has no Officers.
- [x] Save the group and make it immediately available for selection in the current request.
- [x] Retain the group for use in future collation requests.
- [x] Allow the PMO to cancel without creating the group or changing the request.

### 2.4 View request progress on the cover page

> **As a PMO,** I want to view the overall progress of each collation request on the cover page, so that I can quickly identify requests that require attention.

- [x] View each collation request as a summary item on the cover page.
- [x] View progress as approved / total, with the submitted count beside it.
- [x] Show each request as In progress (until every submission is Approved or Auto-approved, then Completed) or Overdue (deadline passed with submissions still not approved).

### 2.5 Track submissions within a collation request

> **As a PMO,** I want to view submission tracking within an individual collation request, so that I can review each Officer's submission and follow up with the relevant Officer or approver.

**Acceptance criteria**

- [x] Open the submission tracking view from an individual collation request.
- [x] View each submission by Officer, project, department, approval (the level it is with and its approver, who returned it, or the outcome), submission date and workflow status. The project shows as blank until the Officer sets it.
- [x] Filter submissions by workflow status.
- [x] Search for a submission by project or Officer.
- [x] Open a submission to see its worksheet, titled by the project (or the request, until the Officer names one) with the officer and due date beneath, when it was last submitted and approved, and its approval progress (4.5).
- [x] See the request's approval levels on its page.

### 2.6 Generate fields from Excel column headers

> **As a PMO,** I want to upload an existing Excel file when creating a template or a collation request from blank, so that its column headers are automatically created as fields and I do not need to add each field individually.

**Acceptance criteria**

- [x] Select **Import columns from Excel** when creating a template, or when launching a request from blank (in **Request details**).
- [x] Upload a supported Excel file.
- [x] Treat the first column as the PMC (each Officer's name). It is never a field.
- [x] Read the other Excel column headers and automatically create a corresponding field for each header.
- [x] Allow the PMO to rename or exclude detected fields before confirming the field structure.
- [x] Suggest an appropriate field type for each detected column based on the imported values (for example Text or Number).
- [x] Suggest Currency for a column whose cells are formatted as Currency or Accounting in Excel, or whose values are written as money (`$4.50`), even when the file has headers only.
- [x] Suggest Dropdown for a column with an Excel dropdown (data validation list), with all its choices as the options: an inline list, cells on any sheet (hidden ones too) or a named range. Otherwise, suggest Dropdown for a small repeated set of values.
- [x] Allow the PMO to change each suggested field type and mark the field as required or optional. A column changed to Dropdown starts with its own distinct values as the options.
- [x] Identify blank, duplicate or unsupported column headers and require them to be resolved before continuing.
- [x] Display the imported fields in the same order as the Excel columns.

### 2.7 Import Excel data rows into the worksheet

> **As a PMO,** I want the data rows of an Excel file to pre-fill the worksheets of a collation request, so that I can reuse available data without entering each record manually.

**Acceptance criteria**

- [x] Pre-fill belongs to the request, not the template. A template holds columns only.
- [x] When launching from blank, import the rows together with the headers, under the detected fields.
- [x] Choose the pre-fill in one place, in the pre-fill card of the launch page, above the recipients: **Pre-fill from** blank worksheets, an Excel file (**Upload Excel**), or an earlier request (2.10). Rows imported with a new template's columns arrive there already chosen. Switching away and back keeps the file. The headers must match the template's field names exactly (ignoring case and spacing), in any order.
- [x] The first column is the PMC and names the Officer whose worksheet each row pre-fills.
- [x] Preserve blank cells as blank values rather than dropping the row.
- [x] Skip completely blank Excel rows.
- [x] Reject a file with any problem as a whole, listing every problem: no matching headers, a row with no PMC, a value that doesn't suit its field, or an Officer on more than one row.
- [x] Warn about headers that match no field and fields with no column, without rejecting the file.
- [x] Require the ticked recipients to be exactly the file's Officers; the PMO makes them match. An Officer is identified by their name, ignoring case and spacing, so two recipients with the same name can't be pre-filled. Otherwise list who is missing or extra, and disable Launch. The server checks this again.
- [x] Store nothing until the request launches. Cancelling or leaving the page discards the file.

### 2.8 View the combined request in a Master Worksheet

> **As a PMO,** I want to view all approved worksheets in one combined sheet, one line per Officer, so that I can review the consolidated data across the collation request.

**Acceptance criteria**

- [x] Open the Master Worksheet from a request.
- [x] Include only Approved or Auto-approved worksheets, one line each.
- [x] Show the PMC (the Officer), then the project, then all fields from the selected template.

### 2.9 Download the Master Worksheet

> **As a PMO,** I want to download the Master Worksheet, so that I can use the consolidated approved data for reporting and downstream analysis.

**Acceptance criteria**

- [x] Select **Download** from the Master Worksheet.
- [x] Download every line currently included in the Master Worksheet.
- [x] Preserve the worksheet field names and column order in the downloaded file.
- [x] Keep Number and Currency values as numbers, with Currency columns formatted as dollars.
- [x] Generate the downloaded file in Excel format.
- [x] Name the file `<request>_<yyyymmdd>.xlsx`.

### 2.10 Pre-fill a request from an earlier request

> **As a PMO,** I want to pre-fill a new collation request with the approved data from a previous request, so that Officers update their existing answers instead of re-entering them and I don't have to download and re-import the Master Worksheet.

**Acceptance criteria**

- [x] Choose **Pre-fill from** an earlier request when launching with a saved template or an edited copy of one, as an alternative to an Excel file. A copy offers the earlier requests on the template it was copied from, and its edits apply live. A template made from blank has none.
- [x] List the earlier requests that used that template.
- [x] Leave the group and ticks as the PMO chose them. Require the ticked recipients to be exactly the earlier request's Officers. Otherwise list who is missing or extra, and disable Launch. The server checks this again.
- [x] Copy each Officer's approved values into their new worksheet, matching fields by name (ignoring case and spacing), as Excel headers are. Convert a value to the new field's type when it fits, and drop it when it doesn't. Drop a Dropdown value that is no longer an option.
- [x] Preview which worksheets will be pre-filled before launching.
- [x] Create the copied values as an ordinary Draft worksheet that the Officer can edit. Nothing is auto-approved.
- [x] Record the source request in the audit history.

### 2.11 Manage groups

> **As a PMO,** I want to edit or delete a saved group, so that it stays current as people and approvers change without my rebuilding it.

**Acceptance criteria**

- [x] Select **Edit** or **Delete** from a group's "⋯" menu on the Groups page.
- [x] Edit in the same dialog as creating a group, starting from the group's saved name and members.
- [x] Edit the chosen group from the launch page too (2.1), in the same dialog. The dialog says changes are saved to the group and apply to every later request.
- [x] Rename the group, keeping the group name unique.
- [x] Add and remove members, under the rules in 2.3.
- [x] Save nothing when any rule is broken, and say which.
- [x] Do not change requests already launched. Their worksheets keep their own Officer, project and approvers.
- [x] Delete only after a confirmation that says launched requests keep their worksheets but can no longer add officers from the group.
- [x] Record every edit and deletion in the audit history.

### 2.12 Delete a collation request

> **As a PMO,** I want to delete a collation request, so that requests launched by mistake or no longer needed don't clutter the cover page or the officers' inboxes.

**Acceptance criteria**

- [x] Select **Delete** from a request's "⋯" menu on the Collation Requests page, or from the request's own page.
- [x] Delete only after a confirmation that says how many worksheets go with it, including any approved ones, and that this can't be undone.
- [x] Delete the request with its worksheets and their remarks. Officers and approvers no longer see it.
- [x] Keep the template the request used.
- [x] Record the deletion in the audit history.

---

## Epic 3: Officer Submission

**Primary persona: Officer (PMC)**

### 3.1 View assigned requests

> **As an Officer (PMC),** I want to view my assigned requests in one inbox, so that I can prioritise and manage my work.

**Acceptance criteria**

- [x] View requests assigned to me.
- [x] See request name, template, project, department, deadline, status and approval (the level it is with). The project shows "Not set yet" until I name it.
- [x] Search requests and filter by Returned, Overdue and Due this week.
- [x] Show badges and counts of work waiting. There are no email or push notifications.
- [x] Sort requests by deadline urgency, latest deadline, oldest submitted or request name.

### 3.2 Complete a worksheet

> **As an Officer (PMC),** I want to enter and maintain data in the assigned worksheet, so that I can provide the information requested by the PMO.

**Acceptance criteria**

- [x] Open an assigned worksheet.
- [x] Enter one set of values, one value for each template-defined field, after the locked PMC column that shows my name. A worksheet is a single record, so each measurement is its own field.
- [x] Edit it in the worksheet grid: the template's fields as columns over one fixed row, with Excel-style column letters, Tab to move between cells, and pasting a row of cells copied from Excel. It is a thin layer on the shadcn Table, with no third-party grid library.
- [x] Validate required fields before submission.
- [x] Retain work as a draft before submission.

### 3.3 Add remarks to a worksheet

> **As an Officer (PMC),** I want to add remarks to my worksheet, so that I can provide additional context or explanation to my approvers.

**Acceptance criteria**

- [x] Open the remarks or discussion panel from the collation request.
- [x] Enter and save a remark while the worksheet is in Draft or Returned status. An approver writes while it is at their level.
- [x] Display each remark with the author, their role (Officer, or the approver's level) and timestamp.
- [x] Allow the author to edit or delete their own remark until the worksheet changes hands.
- [x] Retain saved remarks when the Officer saves the worksheet as a draft.
- [x] Share a remark with the rest of the thread when the worksheet changes hands: the Officer's on submission, an approver's when they decide.
- [x] Retain the remark history when a worksheet is returned and resubmitted.
- [x] Keep remarks a private thread between the Officer and their approvers (every level). The PMO cannot see them, including from the request's worksheet view.

### 3.4 Submit a worksheet

> **As an Officer (PMC),** I want to submit my completed worksheet for approval, so that the information can be reviewed and approved.

**Acceptance criteria**

- [x] Prevent submission when required fields are incomplete.
- [x] Submit the worksheet as one submission.
- [x] Change the workflow status to In review, at the first level.
- [x] Enter the worksheet's project and choose an approver for each of the request's levels: anyone with an active account other than the Officer, and a different person at each level. Both are saved with the draft and required to submit.
- [x] Route the submission to the approver at the first level. Once the worksheet is first submitted the approvers are fixed, so a returned worksheet goes back to the same people.

### 3.5 Review approvers' remarks

> **As an Officer (PMC),** I want to review remarks from my approvers, so that I can understand the feedback and identify what needs to be corrected.

**Acceptance criteria**

- [x] Clearly indicate when a new remark from an approver is available.
- [x] Open the remarks or discussion panel from the returned submission.
- [x] View each remark with the author and timestamp.
- [x] View the complete remark history in chronological order.
- [x] Keep the returning approver's remark visible while reviewing the returned worksheet, naming their level.

### 3.6 Correct and resubmit a returned worksheet

> **As an Officer (PMC),** I want to correct my returned worksheet and resubmit it, so that the issues raised by my approver can be resolved and approval can proceed.

**Acceptance criteria**

- [x] Clearly identify the submission as Returned.
- [x] View remarks in the discussion panel.
- [x] Edit the returned worksheet.
- [x] Resubmit the revised worksheet straight to the level that returned it; the levels before it keep their approvals.
- [x] Change the workflow status to In review, tagged Resubmitted.

---

## Epic 4: Review and Approval

**Primary persona: Approver**

### 4.1 View submissions awaiting review

> **As an approver,** I want to view the submissions I approve, so that I can manage my approval workload.

**Acceptance criteria**

- [x] View every worksheet with me in its approval chain, at any level. A worksheet not submitted yet is listed as with its Officer once they name me; it cannot be expanded or opened until they submit it, and its values never reach the browser.
- [x] Show each active request (deadline not passed) as a collapsible card, open at first, soonest deadline first. Closing a card clears anything ticked in it. Its header shows the request's name with an **Open** badge, the group's name, the deadline with the time left ("12 days left", "1 day left", "Due today"), and how many of my worksheets in it are fully approved (Approved or Auto-approved) with a progress bar.
- [x] Each card has its own table: Officer, Project, Approval progress, Status and Submitted, with its own select-all checkbox.
- [x] Search and filter by status across every card; a card with no matching worksheets is hidden. No stat cards: the Reviews badge counts the worksheets awaiting me.
- [x] Show past requests (deadline passed) below as cards with a **Closed** badge, newest first, each closed until opened, with no checkboxes or approve buttons.
- [x] See which are awaiting my decision (at my level now), which are with other levels, which are with the Officer (not submitted yet, or returned), and which are approved.
- [x] Open a submission directly from the review list (**Open worksheet** in its expanded row).
- [x] Land on the review list after signing in whenever there are worksheets to approve, even with worksheets of my own, and see Reviews before Worksheets in the header. Its badge counts the worksheets awaiting my decision.

### 4.2 Review an Officer submission

> **As an approver,** I want to review the submitted worksheet and its values, so that I can verify the information before deciding.

**Acceptance criteria**

- [x] Open the submitted worksheet. It is read-only unless it is at my level.
- [x] While it is at my level, correct its values in the worksheet grid, autosaved like the Officer's. The project and approvers stay the Officer's.
- [x] Record each correction in the audit history with the fields changed, and show who last edited the values and when.
- [x] Review every template-defined field.
- [x] From the review list, expand a submitted worksheet's row to see its values read-only in the worksheet grid, with **Approve** while it is at my level and **Open worksheet** (the review page) always.

### 4.3 Return a submission with remarks

> **As an approver,** I want to return a submission and explain what must be corrected, so that the Officer can revise the information.

**Acceptance criteria**

- [x] Return the submission to the Officer, giving the reason in the Return dialog. The reason is required and is posted to the remarks thread.
- [x] Change the workflow status to Returned, remembering the level that returned it: the resubmission comes straight back to that level.
- [x] Make the remark visible to the Officer and the other approvers.

### 4.4 Approve a submission

> **As an approver,** I want to approve an acceptable submission, so that it moves on to the next level, or to the PMO's consolidated reporting after the last.

**Acceptance criteria**

- [x] Approve the submission at my level after a plain confirmation that says where it goes next. It asks for no remark: anything else to say goes in the remarks panel.
- [x] Pass it to the next level, or, at the last level, change the workflow status to Approved.
- [x] Make the approved worksheet available in the Master Worksheet.
- [x] Update PMO progress and submission status.
- [x] Only the approver at the deciding level can approve or return it.
- [x] Approve from an expanded row in the review list, after the same confirmation as on the review page.
- [x] Approve several worksheets at once from a request's card: select those at my level (one by one or the card's all), then **Approve selected (N)** in the card's header, and confirm a summary of where each goes next. Any that changed in the meantime are skipped and listed with the reason; the rest are approved. Returning stays one at a time.

### 4.5 View approval progress

> **As an Officer, approver or PMO,** I want to see where a worksheet is in its approval chain, so that I know who has approved it and who it is waiting for.

**Acceptance criteria**

- [x] Show each worksheet's progress level by level: each level with its approver and when they approved.
- [x] Mark the level it is with, the level that returned it, levels still to come, and levels the deadline closed.
- [x] Show the same progress in one line in the Officer's inbox and the PMO's submission tracking.
- [x] In the review list, show progress as a stepper: the Officer's step (**Submitted**, **With officer** or **Not submitted**), then each level by name, my level marked "(you)"; done steps ticked, the current step marked, a returned step marked, later steps grey; hovering a step (or a screen reader) gives who decided and when.
- [x] Say the status from the approver's side: Awaiting you, With <level>, With officer, Approved by all, Auto-approved or Not submitted.

---

## Epic 5: Deadline Automation

**Primary persona: System / PMO**

### 5.1 Auto-approve after the deadline

> **As a PMO,** I want submitted items that remain undecided after the deadline to be automatically approved, so that the collation exercise can progress without outstanding approvals.

**Acceptance criteria**

- [x] Auto-approve submissions that are in review, at any level, when the request deadline passes. Approvals already given stay on record.
- [x] Auto-approve Draft and Returned worksheets that have any values filled in, as filled, keeping blank cells.
- [x] Mark Drafts with no values as Not submitted and exclude them from the Master Worksheet.
- [x] Lock worksheets after the deadline. The deadline is a calendar date that closes at 23:59 SGT.
- [x] Lock at the deadline itself, whenever the sweep runs: every save, submit, decision and remark checks the deadline. The status changes on the sweep's next run: on Kubernetes, the `xsemble-deadlines` CronJob runs `npm run jobs:deadlines` every five minutes (Singapore time); locally and in Docker Compose, the app runs it every minute (`DEADLINE_SWEEP_INTERVAL_SECONDS`).
- [x] Record the status as Auto-approved, distinct from Approved at the last level.
- [x] Include Auto-approved worksheets in the Master Worksheet.

---

## Phase 2 enhancements

_Built as part of Phase 1._

### 6.1 Import worksheet data

> **As an Officer (PMC),** I want to import worksheet data from Excel, so that I can reduce repetitive manual entry if I already have the data collated previously.

**Acceptance criteria**

- [x] Select **Import Excel** from the worksheet toolbar.
- [x] Match columns to the template fields by header name, ignoring case and spacing.
- [x] Coerce and type-check values like typed or pasted cells. Skip and report a row with an invalid value, and drop blank rows.
- [x] Fill the worksheet as a draft from the first valid imported row, and report any further rows in the file.
- [x] Review and edit imported data before submission. Required fields are still enforced on submit.

---

## Epic 7: Accounts, Sign-in and Audit

**Primary persona: Super admin**

### 7.1 Sign in

> **As a user,** I want to sign in with my email and password, so that I see only the screens and data my role allows.

**Acceptance criteria**

- [x] Sign in with the email held in the people directory and a password. The super admin is a person too, with their own email.
- [x] One account per person. The PMO role, and any Officer or approver assignments, decide what the account sees.
- [x] Hash passwords with argon2id, with a minimum length of 12.
- [x] Rate-limit logins per client IP, and lock the account after repeated failures. The client IP is the `X-Forwarded-For` entry added by the app's own proxies (`TRUSTED_PROXY_COUNT`), never one the client can forge.
- [x] Give the same reply for an unknown email, a wrong password, and a locked or disabled account ("The email or password is not correct. Check them and try again."), so the reply never reveals whether an account exists.
- [x] Keep the email after a refused sign-in, never the password.
- [x] Keep sessions on the server, in httpOnly cookies, for 12 hours.
- [x] Signing in replaces any session the browser already had. Setting a password from a setup link signs that browser out, and changing a password signs out every other session.

### 7.2 Manage accounts

> **As the super admin,** I want to create, disable and reset accounts and grant the PMO role, so that only the right people can use the tool.

**Acceptance criteria**

- [x] Create one super admin on first boot from environment variables. Nothing is hardcoded.
- [x] Do not force a password change at the super admin's first login, and exempt that password from the 12-character minimum, so local testing can use a short password. The super admin signs in with `SUPER_ADMIN_EMAIL` (`superadmin@example.gov.sg` in `.env.sample`) and `SUPER_ADMIN_PASSWORD`. Use real values anywhere beyond a developer machine.
- [x] Let only the super admin create, disable and reset accounts, and grant or remove the PMO role.
- [x] Give a new account or a password reset a one-time setup link that expires in 72 hours. The admin passes the link on, since there is no email in Phase 1. No passwords are generated or shared.
- [x] Activate an account for a person who came from a group upload, who has a people record but no account until then.
- [x] Disable accounts, never delete them, so the history of who did what stays complete. The database refuses to delete an account that wrote a remark.

### 7.3 Recover the super admin password

> **As the super admin,** I want a command that resets my password, so that losing it doesn't lock everyone out.

**Acceptance criteria**

- [x] Run a CLI command that prints a one-time reset link for the super admin.

### 7.4 View the audit history

> **As a PMO or the super admin,** I want to see who did what and when, so that every change can be traced.

**Acceptance criteria**

- [x] Record template edits, request launch, submit, return, resubmit, approve and auto-approve.
- [x] Record account events: creation, activation, disabling, password resets and PMO role changes.
- [x] Show who did it and when, filterable and paged.

### 7.5 Understand and recover from errors

> **As any user,** I want every error to say what happened and what to do next, so that I can fix it or get help without guessing.

**Acceptance criteria**

- [x] Word every error message to the SGDS writing guide: what happened, then what to do; plain language, no blame; full sentences without contractions or "please". Every message lives once in the error catalog, and tests check the wording.
- [x] Show a form's errors beside each field, linked to its input, with a summary at the top whose items go to the field, and move focus to the first problem (DSS WU-10, WU-11).
- [x] Check a spreadsheet's type and size before uploading it, and say what to upload instead (DSS WU-12).
- [x] When a worksheet or template changed in another tab or by someone else, keep the message on screen with a Reload button. When the deadline passed or the item was deleted, refresh the page to show where things are now.
- [x] When something unexpected fails, or the app cannot be reached, keep the message on screen until it is closed and show a reference that support can match to the server log. Never show internal error details.
- [x] Show a page-level error, not-found or no-access page inside the app with the header still there, and a Try again button that reloads the failed part of the page.
- [x] Show dates as "1 January 2026" and times as "3:30pm" (SGDS).

---

## Workflow status model

| Status        | Primary owner      | Meaning                                                                                         |
| ------------- | ------------------ | ----------------------------------------------------------------------------------------------- |
| Draft         | Officer            | Worksheet is still being prepared.                                                              |
| In review     | Approver (a level) | Submitted; the approver at the current level decides. Each approval moves it to the next level. |
| Returned      | Officer            | An approver returned it with remarks; resubmitting resumes at that approver's level.            |
| Approved      | PMO / System       | Approved at every level; the worksheet is available for consolidation.                          |
| Auto-approved | PMO / System       | System approved an eligible undecided worksheet after the deadline.                             |
| Not submitted | PMO / System       | Deadline passed with no values; excluded from the Master Worksheet.                             |

In review shows the level it is with ("In review · DD"), with a "Resubmitted" tag after a return. These are the stored statuses; the level is stored beside them.
