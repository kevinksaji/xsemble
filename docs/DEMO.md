# Demo script — launching requests and the approval chain

Run `npm run dev:seeded` (resets the local database, seeds it, starts `next dev`), then open
http://localhost:3000. Every seeded account signs in with its email and the `SEED_PASSWORD` from `.env`
(`demo-password-2026`).

| Who                    | Email                          | Role                  |
| ---------------------- | ------------------------------ | --------------------- |
| Pat Lim                | `pat.pmo@example.gov.sg`       | PMO (drives the demo) |
| Sarah Tan              | `sarah.tan@example.gov.sg`     | Officer (PMC)         |
| Head Lim               | `head.lim@example.gov.sg`      | Approver at Head      |
| Deputy Director Faisal | `dd.faisal@example.gov.sg`     | Approver at DD        |
| Director Chen          | `director.chen@example.gov.sg` | Approver at Director  |

## What is already seeded

- Group **Project Reporting**: five officers (PMCs). Each chooses their own project and an approver
  for each level on their worksheet.
- Template **Metrics**: Uptime %, Open tickets, Trend.
- Request **Product Metrics Q3**: closed last quarter, approved through Head → DD → Director (the
  pre-fill source).
- Request **Q4 Readiness Check**: open, sent to Sarah only. Her Draft has no project or approvers
  yet, ready to try a first submission.
- Request **Q4 Risk Review**: worksheets at each stage of the chain: Aisha's with Head, Rahim's with
  DD, Bryan's returned by DD.

## Act 1 — three ways to launch (sign in as Pat, Requests → New Request)

Every launch is one page: Request details (with the **Approval levels**, Head → DD → Director by
default), the template, the pre-fill with its preview, then the recipients.

1. **Use existing template** — pick _Metrics_. Name it "Product Metrics Q4" and set the deadline to
   7 days from today. Under **Pre-fill from** pick _Product Metrics Q3_, then choose _Project
   Reporting_ (all five are ticked). The preview shows the five worksheets (PMC column first)
   filled with last quarter's approved values. Launch.
2. **Copy existing template** — pick _Metrics_ and name the copy "Metrics + Risk". Add one field
   ("Risk level", Dropdown: Low, Medium, High), _Project Reporting_ with all five, no pre-fill (the
   new column is blank anyway). Launch. The original _Metrics_ is untouched (Templates page).
3. **Start from blank** — _Import columns from Excel_ (in Request details) with
   `docs/sample-data/template-import.csv`. Its first column is the PMC; the other headers become
   fields (Budget → Number, Status → Dropdown, Go-live date → Date) and the rows become the
   pre-fill. Name it "Project Health Check", choose _Project Reporting_ (its five officers are the
   file's), and Launch.

## Act 2 — the approval chain (optional, ~4 minutes)

Use the request launched in step 1, so the worksheets are already filled from Q3.

1. Sign in as `sarah.tan@example.gov.sg`: open _Product Metrics Q4_. Her name is already in the
   locked PMC column. Under **Submission details**, enter the project ("HR Portal 2") and pick Head
   Lim, Deputy Director Faisal and Director Chen, then **Submit to Head**.
2. Sign in as `head.lim@example.gov.sg`: Reviews (grouped by template) → open it, correct a value,
   then **Approve and send to DD**.
3. Sign in as `dd.faisal@example.gov.sg`: approve it on to the Director, or return it to show that
   Sarah's resubmission comes straight back to DD.
4. Sign in as `director.chen@example.gov.sg`: **Approve (final)**. Approval progress shows every
   level done.
5. Back as Pat: open the request → Master Worksheet → Download.

Reset any time with `npm run dev:seeded`.
