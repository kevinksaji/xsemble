# xSemble

Internal data-collation tool for PMG.

A PMO builds a template (or imports one from Excel) and launches a collation request to a group of
officers, with its approval levels (Head, DD, Director by default). Each officer fills one
worksheet, names its project, picks an approver for each level and submits it. Each approver in
turn approves it (on to the next level), corrects its values, or returns it with remarks; a
resubmission resumes at the level that returned it. The PMO downloads every approved worksheet as
one line of a Master Worksheet. Undecided work is auto-approved at the deadline.

- **New to the code?** Start with the reading roadmap: [`docs/ONBOARDING.md`](docs/ONBOARDING.md)
- Technical documentation, including the requirements (user stories):
  [`docs/TECHNICAL_DOCUMENTATION.md`](docs/TECHNICAL_DOCUMENTATION.md)
- User guide for every role: [`docs/USER_GUIDE.md`](docs/USER_GUIDE.md)
- Conventions, architecture and layering: [`CLAUDE.md`](CLAUDE.md)

## Stack

Node 26 · Next.js 16.4 (App Router) · React 19.3 · TypeScript · Drizzle ORM 0.45 + `pg` ·
PostgreSQL 17 · shadcn/ui (Base UI) + Tailwind 4 · TanStack Table 9 · React Hook Form 7 · Zod 4 ·
Vitest + PGlite.

## Local setup

```bash
nvm use                        # Node 26 from .nvmrc (or any Node 26 install)
npm install
cp .env.sample .env            # set the super admin email/password inside
npm run dev:local              # starts Postgres in Docker (port 5434), migrates, runs next dev
```

Open http://localhost:3000 and sign in with the `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` from your
`.env`. Then you can create accounts (each gets a one-time setup link) and grant the PMO role.

Demo data (local database only):

```bash
npm run dev:seeded   # reset the local database, seed it, start the app (needs SEED_PASSWORD in .env)
```

The seed creates two open requests with worksheets at every approval stage. Demo accounts sign in
with their email and `SEED_PASSWORD`: `pat.pmo@example.gov.sg` (PMO), `sarah.tan@…`,
`aisha.rahman@…`, `rahim.osman@…`, `bryan.koh@…`, `nicole.chua@…` (officers), `head.lim@…`,
`dd.faisal@…`, `director.chen@…` (approvers), all at `example.gov.sg`. See
[`docs/DEMO.md`](docs/DEMO.md).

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
| `npm run schema:dbml`               | Write `docs/schema.dbml` (ER diagram source) from `src/db/schema.ts`      |
| `npm run drizzle:check`             | Validate the migration history                                            |
| `npm run drizzle:studio`            | Browse the database with Drizzle Studio                                   |
| `npm run migrate`                   | Apply pending migrations to `DATABASE_URL`                                |
| `npm run seed`                      | Demo data — local database only                                           |
| `npm run jobs:deadlines`            | Run the scheduled jobs once (deadline auto-approve, housekeeping)         |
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
scripts/           migrate (and on Vercel deploys), seed, deadline sweep, super admin reset, schema diagram
```

UI never imports repositories or the database (enforced by ESLint). See [`CLAUDE.md`](CLAUDE.md)
for the full conventions: tables, forms, shadcn-first UI.

## Running with Docker Compose

```bash
SUPER_ADMIN_NAME='Your Name' SUPER_ADMIN_EMAIL=you@example.gov.sg SUPER_ADMIN_PASSWORD='choose-a-strong-one' docker compose --profile app up --build
```

Services: `db` (Postgres 17, volume `pgdata`), `migrate` (one-shot, applies migrations) and `app`
(the Next.js standalone server, which runs the deadline sweep in-process every
`DEADLINE_SWEEP_INTERVAL_SECONDS`).

## Deploying on Vercel (current hosting)

Vercel runs `npm run vercel-build`: `next build`, then the pending migrations against
`DATABASE_URL`, on **production** deploys only (preview deploys skip them). Back up the database
before deploying a migration that drops or deletes data. See TECHNICAL_DOCUMENTATION.md §17.4.

## Deploying on Kubernetes (Nutanix)

The Kubernetes manifests live in the infra repo, not here. This repo ships the images and the
commands they run; the infra repo decides how and when they run. The app is stateless: every
replica reads and writes only Postgres, so it scales out with no shared volume.

What the infra repo needs to run:

| Workload         | Image target | Command                  | Notes                                                                                                     |
| ---------------- | ------------ | ------------------------ | --------------------------------------------------------------------------------------------------------- |
| Web Deployment   | `runner`     | (image default)          | Port 3000. Liveness `/api/health`, readiness `/api/health/ready`. Set `DEADLINE_SWEEP_INTERVAL_SECONDS=0` |
| Migrate Job      | `tools`      | `npm run migrate`        | Once per release, and finished before the web rollout                                                     |
| Deadline CronJob | `tools`      | `npm run jobs:deadlines` | Every five minutes, `timeZone: Asia/Singapore`, `concurrencyPolicy: Forbid`. Exits non-zero on failure    |

- Build both images from the same commit and deploy them with the same tag, so the CronJob and the
  migrations never run code from a different release than the web pods.
- All three need the same environment (see [Environment](#environment)): non-secret settings in a
  ConfigMap, and `DATABASE_URL` and `SUPER_ADMIN_*` in a Secret.
- Both images run as a numeric non-root user (`runner` 1001, `tools` 1000), so `runAsNonRoot` works.
  The web pod can use `readOnlyRootFilesystem` if `/app/.next/cache` and `/tmp` are writable
  (`emptyDir`).
- The ingress must allow request bodies of at least 12 MB (spreadsheet imports are up to 10 MB;
  `serverActions.bodySizeLimit` in `next.config.ts`).

```bash
docker build --target runner -t <registry>/xsemble-app:<tag> .
docker build --target tools  -t <registry>/xsemble-tools:<tag> .
```

**Client IP for sign-in limits.** Sign-in is rate-limited per client IP (7.1), read from
`X-Forwarded-For`. Only the entries added by your own proxies can be trusted, so the app takes the
entry `TRUSTED_PROXY_COUNT` places from the right, never the leftmost one that a client can forge
([`src/lib/client-ip.ts`](src/lib/client-ip.ts)). For that entry to be the real client:

- give the ingress controller's Service `externalTrafficPolicy: Local` (or enable the PROXY protocol
  on the load balancer and the controller), so it sees the client's address rather than a node's;
- with only the ingress in front, keep `TRUSTED_PROXY_COUNT=1`; if a load balancer in front of it
  also appends to `X-Forwarded-For`, set it to `2`.

If the header has fewer entries than that, the app logs a warning and skips the per-IP limit;
account lockout still applies.

## Environment

See [`.env.sample`](.env.sample). All variables are validated at startup by [`src/env.ts`](src/env.ts).

| Variable                                                          | Purpose                                                                                        |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `DATABASE_URL` / `DATABASE_POOL_MAX`                              | Postgres connection and pool size                                                              |
| `APP_URL`                                                         | Public base URL, used in setup links                                                           |
| `SUPER_ADMIN_NAME` / `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` | First-boot super admin, a person in the directory who signs in with their email (created once) |
| `DEADLINE_SWEEP_INTERVAL_SECONDS`                                 | In-app deadline sweep interval; `0` disables it (Kubernetes, where the CronJob runs it)        |
| `TRUSTED_PROXY_COUNT`                                             | Proxies that append to `X-Forwarded-For`, for the sign-in IP limit (default 1)                 |
| `LOG_LEVEL`                                                       | Lowest log level written as JSON to stdout (default `info`)                                    |
