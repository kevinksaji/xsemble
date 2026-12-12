# Demo script — the approval flow

Run `npm run dev:seeded` (resets the local database, seeds it, starts `next dev`), then open
http://localhost:3000. Every seeded account signs in with its email and the `SEED_PASSWORD` from
`.env` (`demo-password-2026`). The seed refuses to run without it.

Use a normal window and a private window so you can be signed in as two people at once.

| Who                    | Email                          | Role                                           |
| ---------------------- | ------------------------------ | ---------------------------------------------- |
| Pat Lim                | `pat.pmo@example.gov.sg`       | PMO                                            |
| Sarah Tan              | `sarah.tan@example.gov.sg`     | Officer (PMC)                                  |
| Aisha Rahman           | `aisha.rahman@example.gov.sg`  | Officer (PMC)                                  |
| Rahim Osman            | `rahim.osman@example.gov.sg`   | Officer (PMC)                                  |
| Bryan Koh              | `bryan.koh@example.gov.sg`     | Officer (PMC)                                  |
| Nicole Chua            | `nicole.chua@example.gov.sg`   | Officer (PMC)                                  |
| Head Lim               | `head.lim@example.gov.sg`      | Approver at Head                               |
| Deputy Director Faisal | `dd.faisal@example.gov.sg`     | Approver at DD                                 |
| Director Chen          | `director.chen@example.gov.sg` | Approver at Director                           |
| Super Admin            | `superadmin@example.gov.sg`    | Super admin (`SUPER_ADMIN_PASSWORD` in `.env`) |

## What is seeded

One group (_Project Reporting_, the five officers), one template (_Project Status_: Go-live date,
Status, Budget, Notes), two open requests and one past request. Every worksheet got where it is
through the real workflow, so its approval progress, remarks and audit history match.

**Q4 Project Status**: levels Head → DD → Director, due in 10 days.

| Officer | Project               | Stage                                                                    |
| ------- | --------------------- | ------------------------------------------------------------------------ |
| Sarah   | HR Portal 2           | **Draft**: filled in, approvers chosen, not submitted                    |
| Aisha   | HR Portal 3           | **In review · Head** (1 of 3), with a remark she wrote before submitting |
| Rahim   | Payroll Modernisation | **In review · DD** (2 of 3): Head corrected the budget, then approved    |
| Nicole  | Border Ops Radar      | **In review · Director** (3 of 3): Head and DD approved                  |
| Bryan   | NGVTSS                | **Returned by DD**, with the reason in the remarks                       |

**Q4 Budget Confirmation**: levels Head → Director, due in 2 days.

| Officer | Project               | Stage                                                                             |
| ------- | --------------------- | --------------------------------------------------------------------------------- |
| Sarah   | HR Portal 2           | **Approved**: in the Master Worksheet                                             |
| Rahim   | Payroll Modernisation | **In review · Head** (1 of 2)                                                     |
| Bryan   | NGVTSS                | **In review · Director, Resubmitted**: returned by the Director, fixed, sent back |

**Q3 Project Status**: levels Head → DD → Director, deadline a month ago, closed by the deadline
sweep.

| Officer | Project               | Stage                                            |
| ------- | --------------------- | ------------------------------------------------ |
| Sarah   | HR Portal 2           | **Approved** at all three levels                 |
| Rahim   | Payroll Modernisation | **Auto-approved**: still with DD at the deadline |
| Bryan   | NGVTSS                | **Auto-approved**: filled in, never submitted    |

## Walkthrough

1. **The PMO's view.** Sign in as Pat. **Requests** shows the two Q4 requests as In progress
   with their approved / total, and _Q3 Project Status_ as Completed. Open _Q4 Project Status_ → **Submission Tracking**: one worksheet at each
   stage, with who it is with. Open Rahim's to see its approval progress (no remarks: they are
   private to the officer and approvers). _Q4 Budget Confirmation_ → **Master Worksheet** shows
   Sarah's approved line, ready to **Download**.
2. **An approver's queue.** Sign in as Head Lim. **Reviews** (badge: 2 awaiting) lists every
   worksheet with Head Lim in its chain, one card per request: the two Q4 requests under **Active
   collation requests**, each with its group, deadline and time left and how many are fully
   approved, and _Q3 Project Status_ closed under **Past collation requests**. Each row's stepper
   shows the Officer's step and each level, with **Head (you)**. Aisha's and Rahim's await a decision;
   Sarah's draft is listed as with the officer (it opens once she submits); the rest are with
   other levels, returned or approved. Select Aisha's row to see her values in place, then **Open
   worksheet**, read her remark and **Approve and send to DD**. Or tick Aisha's row and select
   **Approve selected (1)** in her card's header, and confirm.
3. **The middle level.** Sign in as Faisal. Rahim's worksheet shows Head's correction ("Last
   edited") and remark. Approve it on to the Director, or **Return to officer** with a reason.
4. **The last level.** Sign in as Director Chen. Approve Nicole's with **Approve (final)**: it
   appears in _Q4 Project Status_'s Master Worksheet. Bryan's _Q4 Budget Confirmation_ worksheet
   is tagged Resubmitted, with Head's approval kept.
5. **A returned worksheet.** Sign in as Bryan. _Q4 Project Status_ shows "Changes requested by DD"
   with the reason. Change the go-live date and **Resubmit to DD**: it skips Head, whose approval
   stands.
6. **A first submission.** Sign in as Sarah. Her _Q4 Project Status_ draft is ready: **Submit to
   Head**, then watch it appear in Head Lim's queue.

Reset any time with `npm run dev:seeded`.
