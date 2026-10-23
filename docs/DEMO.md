# Demo script — the three ways to create a collation request

Run `npm run dev:seeded` (resets the local database, seeds it, starts `next dev`), then open
http://localhost:3000. Every seeded account signs in with its email and the `SEED_PASSWORD` from `.env`
(`demo-password-2026`).

| Who           | Email                          | Role                   |
| ------------- | ------------------------------ | ---------------------- |
| Pat Lim       | `pat.pmo@example.gov.sg`       | PMO (drives the demo)  |
| Sarah Tan     | `sarah.tan@example.gov.sg`     | Officer, "HR Portal 2" |
| Director Chen | `director.chen@example.gov.sg` | Approving Officer      |

## What is already seeded

- Group **Project Reporting**: six projects, each with one Officer and one Approving Officer.
- Template **Metrics**: Uptime %, Open tickets, Trend.
- Request **Product Metrics Q3**: closed last quarter, all six worksheets approved (the pre-fill source).

## Act 1 — three ways to launch (sign in as Pat, Requests → New Request)

1. **Use existing template** — pick _Metrics_. Name it "Product Metrics Q4", set the deadline to
   7 days from today, Next. Choose _Project Reporting_, tick all six members, and under **Pre-fill from**
   pick _Product Metrics Q3_. Preview shows the six worksheets already filled with last quarter's
   approved values. Launch.
2. **Copy existing template** — pick _Metrics_ and name the copy "Metrics + Risk". Add one field
   ("Risk level", Dropdown: Low, Medium, High), Next, _Project Reporting_ with all six, no pre-fill
   (the new column is blank anyway). Launch. The original _Metrics_ is untouched (Templates page).
3. **Start from blank** — _Import Excel_ with `docs/sample-data/template-import.csv`. The headers become
   fields (Budget → Number, Status → Dropdown, Go-live date → Date) and the rows become pre-fill. Name it
   "Project Health Check", Next, _Project Reporting_ with all six members (the file's six projects match
   the group exactly, so Launch is enabled). Launch.

## Act 2 — the rest of the loop (optional, ~2 minutes)

Use the request launched in step 1, so the worksheets are already filled from Q3.

1. Sign in as `sarah.tan@example.gov.sg`: open "HR Portal 2" in _Product Metrics Q4_, change a value if you
   like, and Submit.
2. Sign in as `director.chen@example.gov.sg`: Reviews → approve it.
3. Back as Pat: open the request → Master Worksheet → Download.

Reset any time with `npm run dev:seeded`.
