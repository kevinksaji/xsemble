# xSemble Phase 1 — build plan

Requirements source of truth: [`xsemble-user-stories.md`](./xsemble-user-stories.md).
Platform, workflow and data rules live inside the stories they apply to.
Story IDs (e.g. `2.6`, `7.2`) are referenced throughout the code and this plan.

## 0. Rebuild ground rules

- Clean rebuild. The previous codebase is preserved at `C:\Users\Kevin\Desktop\xcollation-legacy`
  and is **not** imported from. Git history in this folder is kept; nothing is committed by agents.
- Toolchain: Node 26, Next.js 16.4 (App Router, Turbopack), React 19.3, TypeScript 5,
  Drizzle ORM 0.45 (latest stable; 1.0 is still RC) + `pg`, Postgres 17, shadcn/ui 4 (Base UI, `base-nova`),
  Tailwind 4, Zod 4, t3-env, TanStack Table 9, Vitest 5 (+ PGlite for DB tests).
- `cacheComponents` is **off**: every page is per-user and session-gated, so it would only add
  Suspense/`instant` ceremony with no caching benefit.

## 1. Architecture

One-directional data flow; `src/app/` holds routes only:

```
Server Component ── reads ──▶ src/data/<domain>.ts      server-only DAL, auth-checked
client UI ──────── writes ─▶ src/actions/<domain>.ts   "use server", Zod-validated, auth-checked
                                    │
                                    ▼
                        src/repositories/<domain>.ts    Drizzle only
                                    ▼
                             src/db/schema.ts
```

- UI never imports `src/repositories/`, `@/lib/db` or `@/db/*` (ESLint-enforced, types included).
- Reads are not Server Actions: Next documents Server Functions as sequential, POST-reachable
  mutation endpoints.
- `src/app/api/**` Route Handlers (file upload/download, Excel export) may call repositories after
  their own validation + auth.
- Pure domain logic (no I/O) lives in `src/lib/domain/` and is unit-tested.
- Auth: `src/lib/auth/` — argon2id, server-side sessions (hashed token in DB, httpOnly cookie),
  login rate limit + lockout, DAL helpers (`requireUser`, `requirePmo`, `requireSuperAdmin`).
  `src/proxy.ts` only does the optimistic cookie redirect; every action re-checks.

## 2. Data model (Postgres)

| Table                     | Purpose                                                                                                                                                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `people`                  | People directory (name, department, and a required unique email: a person is identified by email). Seeded/updated from group uploads and account creation (2.3).                                                                                        |
| `users`                   | Accounts. `person_id` (required, unique: every account is a person, and their email and name come from `people`), `password_hash`, `status` (pending/active/disabled), `is_super_admin`, `is_pmo`, lockout fields. Sign-in is by `people.email`.        |
| `sessions`                | Server-side sessions (sha256 of token), expiry.                                                                                                                                                                                                         |
| `setup_tokens`            | One-time setup/reset links, 72 h expiry (7.2).                                                                                                                                                                                                          |
| `login_attempts`          | Per-IP throttling window.                                                                                                                                                                                                                               |
| `groups`, `group_members` | Reusable officer groups. Member = a person (an Officer / PMC), listed once per group (2.3, CSV columns Name/Email/Department). No project or approver: officers set those on their worksheet (3.4).                                                     |
| `templates`               | Name (unique), `fields` JSON, `version`, `based_on_template_id` (1.4).                                                                                                                                                                                  |
| `collation_requests`      | `ref` (req_xxxx), name, description, template snapshot (`fields` frozen at launch — 1.5), deadline date + `deadline_at` (23:59 SGT), `closed_at` once the deadline sweep ran, and `group_id` (the one group it went to; null if that group is deleted). |
| `submissions`             | One per officer per request, unique by officer (2.1). Project and approver are null until the officer sets them (3.4). Status, `values` JSON (the worksheet's single set of values), timestamps.                                                        |
| `remarks`                 | Threaded remarks per submission (author, body, timestamps, soft-delete).                                                                                                                                                                                |
| `remark_reads`            | Last-seen marker per user per submission ("new remark" indicator, 3.5).                                                                                                                                                                                 |
| `uploaded_files`          | File Upload cells, stored on local disk/volume, ≤10 MB.                                                                                                                                                                                                 |
| `audit_events`            | Who did what and when (7.4 audit list + account events).                                                                                                                                                                                                |

Statuses (stored): `not_submitted`, `draft`, `submitted`, `returned`, `resubmitted`, `approved`, `auto_approved`.
Display: `submitted`/`resubmitted` → "Awaiting review" (+ "Resubmitted" tag).
Request status (derived): In progress / Completed / Overdue.

## 3. Routes

| Route                                           | Persona                                                                            | Stories                       |
| ----------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------- |
| `/login`, `/setup/[token]`, `/account/password` | all                                                                                | 7.1                           |
| `/`                                             | redirect to the user's home                                                        |                               |
| `/requests`                                     | PMO cover page: stat cards, search, filters, table, delete                         | 2.4, 2.12                     |
| `/requests/new` (`?template=`, `?copyFrom=`)    | Launch: name, description, deadline, recipients (groups/members), preview, confirm | 1.1, 2.1, 2.2, 2.3, 2.7, 2.10 |
| `/requests/[ref]`                               | Master Worksheet + Submission Tracking tabs, Add officers, Download, Delete        | 2.5, 2.8, 2.9, 2.12           |
| `/templates`                                    | Templates: Launch · Duplicate · Edit                                               | 1.3, 1.6                      |
| `/templates/new` (`?from=`)                     | Column settings with a live preview beneath them, Import Excel                     | 1.1, 1.2, 1.3, 1.4, 2.6       |
| `/templates/[id]`                               | Edit template                                                                      | 1.5                           |
| `/groups`                                       | Groups list, create / edit / delete group (manual + CSV/Excel import)              | 2.3, 2.11                     |
| `/worksheets`, `/worksheets/[id]`               | Officer inbox + worksheet                                                          | 3.1–3.6                       |
| `/reviews`, `/reviews/[id]`                     | AO queue + review                                                                  | 4.1–4.4                       |
| `/admin/accounts`                               | Super admin: accounts, PMO flag, setup links                                       | 7.2                           |
| `/audit`                                        | Audit history (super admin + PMO)                                                  | 7.4                           |
| `/api/files`, `/api/files/[id]`                 | Upload / download File Upload cells                                                | 1.3                           |
| `/api/requests/[ref]/export`                    | `.xlsx` Master Worksheet download                                                  | 2.9                           |

## 4. Background job

`processDeadlines()` (repository, idempotent, row-locked) applies 5.1 deadline rules to every
request whose `deadline_at` has passed and `closed_at` is null. It runs:

- every minute from `src/instrumentation.ts` (Node runtime, `DEADLINE_SWEEP_INTERVAL_SECONDS`, 0 disables), and
- on demand via `npm run jobs:deadlines` (for a Kubernetes CronJob later).

Worksheet locking is enforced by time (`now > deadline_at`) on every write, so it never depends on the sweep.

## 5. Build order

1. Scaffold + config (env, lint, prettier, vitest, Docker) ✅ as we go
2. Schema + migrations; PGlite test harness
3. Pure domain logic + unit tests (fields, deadline, status machine, Excel parsing, group upload)
4. Auth (super admin bootstrap, login, sessions, setup links, admin accounts, CLI reset)
5. App shell (header, nav with badge counts, role-aware home)
6. Templates (library, editor, Import Excel, duplicate, edit + audit)
7. Groups (manual + CSV/Excel upload)
8. Launch request (two steps: template and details; recipients, pre-fill and the worksheets table; confirm)
9. PMO request detail (tracking, master worksheet, add officers, xlsx export)
10. Officer inbox + worksheet grid (autosave, remarks, files, submit/resubmit)
11. AO queue + review (return with remark, approve)
12. Deadline automation
13. Audit page, seed script, README
14. `npm run check` + `npm run build` green

## 6. Out of scope

Notifications beyond in-app counts, SSO and email. Officer Excel import (6.1, the only Phase 2 story in the
doc) is built: **Import Excel** on the officer worksheet matches columns to the template fields by
header name, skips invalid rows with a reason, and fills the worksheet's values from the first valid
row (`src/lib/domain/worksheet-import.ts`).

## 7. Status (18 Oct 2026)

Steps 1–14 are built. Verified by `npm run check` (unit tests plus a PGlite workflow test that
runs the real migrations), `npm run build`, and a browser walk-through of the full loop: super-admin
first login → accounts → PMO Import Excel → launch with pre-fill → officer fill/validate/remark/
submit → AO return → officer resubmit → AO approve → Master Worksheet → `.xlsx` download → audit.

## 8. Interpretations where the stories leave room

These are the build choices made where the stories don't decide. Review and
change them if they're wrong.

| Area                         | Choice                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pre-fill rows (2.7)          | Pre-fill belongs to the request, and nothing is stored before launch. The first Excel column is the PMC (the officer's name, matched ignoring case and spacing). A blank launch builds rows from the import dialog; an existing or copied template reads the upload on the first step against its field names (exact, ignoring case and spacing). The file is rejected whole on any problem, and the server re-checks the rows at launch. |
| Template + request (2.1)     | `/requests/new?start=existing\|copy\|blank` is one page. A new or copied template is inserted in the launch's own transaction, so a refused launch leaves no template.                                                                                                                                                                                                                                                                    |
| Remark visibility (3.3, 4.3) | A remark becomes visible to the other party when the turn it was written in ends: officer notes appear for the AO on submit; AO remarks appear for the officer on return/approve. Authors can edit/delete their own remark until then. Returning requires a remark.                                                                                                                                                                       |
| AO choice (3.4)              | The officer enters the project and picks the Approving Officer on their worksheet: anyone with an active account other than themselves. Both are required to submit; the approver is fixed after the first submission, so a returned worksheet goes back to the same AO.                                                                                                                                                                  |
| Request status               | Literal reading of 2.4: a request stays **Overdue** after the deadline if any worksheet ended Not submitted.                                                                                                                                                                                                                                                                                                                              |
| "Has values" at the deadline | A row with at least one filled cell. A completely blank row is dropped on submit and at the deadline.                                                                                                                                                                                                                                                                                                                                     |
| Sessions                     | Fixed 12-hour server-side sessions; password change signs out other sessions.                                                                                                                                                                                                                                                                                                                                                             |
| Lockout                      | 5 failed attempts lock an account for 15 minutes; 20 failures per IP per 15 minutes are throttled.                                                                                                                                                                                                                                                                                                                                        |
| Uploads                      | Downloads are always served as attachments with `nosniff` and a sandbox CSP; a File Upload cell can only reference files uploaded to the same worksheet.                                                                                                                                                                                                                                                                                  |
| Import limits                | `.xlsx` (first visible sheet) or `.csv`, up to 10 MB / 5,000 rows / 100 columns.                                                                                                                                                                                                                                                                                                                                                          |
| Officer inbox filters (3.1)  | Status (Returned / Draft / Awaiting review / Approved or closed), deadline (Due this week / Overdue), and sorts for earliest deadline, latest deadline, oldest submitted and request name.                                                                                                                                                                                                                                                |
| Audit visibility             | PMO sees template/group/request/submission events; the super admin also sees account events.                                                                                                                                                                                                                                                                                                                                              |
