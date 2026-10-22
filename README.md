# xSemble

Internal data-collation tool for PMG.

A PMO builds a template (or imports one from Excel), launches a collation request to groups of
officers, officers fill one worksheet per project and submit it to their Approving Officer (AO),
AOs approve or return with remarks, and the PMO downloads every approved row as one Master
Worksheet. Undecided work is auto-approved at the deadline.

- Requirements: [`docs/xsemble-user-stories.md`](docs/xsemble-user-stories.md) (the user stories)
- Architecture, data model, routes: [`docs/PLAN.md`](docs/PLAN.md)
- Conventions for contributors and agents: [`CLAUDE.md`](CLAUDE.md)

## Stack

Node 26 · Next.js 16.4 (App Router) · React 19.3 · TypeScript · Drizzle ORM 0.45 + `pg` ·
PostgreSQL 17 · shadcn/ui (Base UI) + Tailwind 4 · TanStack Table 9 · React Hook Form 7 · Zod 4 ·
Vitest + PGlite.

## Local setup

```bash
fnm use 26                     # or any Node 26 install
npm install
cp .env.sample .env            # set the super admin email/password inside
npm run dev:local              # starts Postgres in Docker (port 5434), migrates, runs next dev
```

Open http://localhost:3000 and sign in with the `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` from your
`.env`. Then you can create accounts (each gets a one-time setup link) and grant the PMO flag.

Demo data (local database only):

```bash
SEED_PASSWORD="a-long-local-password" npm run seed   # demo accounts use that password
npm run seed                                         # …or print one-time setup links instead
```

Demo accounts sign in with their email: `pat.pmo@example.gov.sg` (PMO), `sarah.tan@…`,
`rahim.osman@…`, `bryan.koh@…`, `nicole.chua@…` (officers), `director.chen@…`, `dd.faisal@…` (AOs),
all at `example.gov.sg`.

## Commands

| Command                             | What it does                                                              |
| ----------------------------------- | ------------------------------------------------------------------------- |
| `npm run dev:local`                 | Postgres (Docker) + migrations + `next dev`                               |
| `npm run db:up` / `npm run db:down` | Start / stop the Docker Postgres on its own                               |
| `npm run check`                     | typecheck + lint + format check + tests — run before every change is done |
| `npm test` / `npm run test:watch`   | Vitest (DB tests run on in-process PGlite — no Docker needed)             |
| `npm run format`                    | Prettier, writing changes                                                 |
| `npm run build`                     | Production build (`output: "standalone"`)                                 |
| `npm run drizzle:generate`          | Generate a SQL migration from `src/db/schema.ts`                          |
| `npm run drizzle:check`             | Validate the migration history                                            |
| `npm run drizzle:studio`            | Browse the database with Drizzle Studio                                   |
| `npm run migrate`                   | Apply pending migrations to `DATABASE_URL`                                |
| `npm run seed`                      | Demo data — local database only                                           |
| `npm run jobs:deadlines`            | Run the deadline auto-approve sweep once                                  |
| `npm run admin:reset-password`      | Print a one-time reset link for a lost super admin password               |

The production build runs with `node .next/standalone/server.js` (as the Docker image does), not
`next start`.

## Project layout

```
src/app/           routes only; route-private UI in <segment>/_components/
src/actions/       "use server" mutations (Zod-validated, auth-checked)
src/data/          server-only reads for Server Components
src/repositories/  Drizzle queries
src/components/    ui/ (shadcn, generated) · layout/ · common/ · worksheet/ · groups/ · templates/ · auth/
src/hooks/         useServerAction — the one way UI calls a Server Action
src/lib/schemas/   Zod form schemas shared by forms (React Hook Form) and Server Actions
src/lib/domain/    pure business rules (unit-tested)
src/lib/auth/      sessions, passwords, setup tokens, role checks
scripts/           migrate, seed, deadline sweep, super admin reset
```

UI never imports repositories or the database (enforced by ESLint). See [`CLAUDE.md`](CLAUDE.md)
for the full conventions: tables, forms, shadcn-first UI.

## Running with Docker Compose

```bash
SUPER_ADMIN_NAME='Your Name' SUPER_ADMIN_EMAIL=you@example.gov.sg SUPER_ADMIN_PASSWORD='choose-a-strong-one' docker compose --profile app up --build
```

Services: `db` (Postgres 17, volume `pgdata`), `migrate` (one-shot, applies migrations), `app`
(Next.js standalone server, uploads on volume `uploads`). Each maps to a Kubernetes workload
later: Deployment for `app`, a Job for `migrate`, and optionally a CronJob running
`npm run jobs:deadlines` with `DEADLINE_SWEEP_INTERVAL_SECONDS=0` on the app.

## Environment

See [`.env.sample`](.env.sample). All variables are validated at startup by [`src/env.ts`](src/env.ts).

| Variable                                                          | Purpose                                                                                        |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `DATABASE_URL` / `DATABASE_POOL_MAX`                              | Postgres connection and pool size                                                              |
| `APP_URL`                                                         | Public base URL, used in setup links and export hyperlinks                                     |
| `SUPER_ADMIN_NAME` / `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` | First-boot super admin, a person in the directory who signs in with their email (created once) |
| `UPLOAD_DIR` / `MAX_UPLOAD_MB`                                    | File Upload storage (local disk / volume), default 10 MB                                       |
| `DEADLINE_SWEEP_INTERVAL_SECONDS`                                 | In-app deadline sweep interval; `0` disables it                                                |
