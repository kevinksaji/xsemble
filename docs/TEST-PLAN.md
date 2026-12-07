# xSemble manual test plan: the approval flow

A walkthrough of the approval flow on the seeded demo data: what each role sees, every action at
every stage, and what the deadline does. **Do the parts in order**: each part starts from the state
the previous one left, and the expected counts depend on it. The exception is Part 10 (approving
several at once), which starts from a fresh seed.

- Each row has an **ID**, the **steps** to do, and the **expected** result. If the app does
  something else, write down the ID and what you saw.
- Story numbers (e.g. 4.3) refer to Part B of
  [`TECHNICAL_DOCUMENTATION.md`](TECHNICAL_DOCUMENTATION.md#part-b-requirements).
- Text in quotes is what the screen should say, word for word.
- **Bold** words are buttons, links, tabs or menu items to click.
- "⋯" is the actions menu at the end of a table row.

Budget about 1–1½ hours for the whole plan.

---

## 0. Setup

### 0.1 Before you start

1. Docker Desktop is running.
2. Node 26 is active (`node -v` prints `v26…`) and `npm install` has been run.
3. `.env` exists (copy `.env.sample` if not) and contains `SEED_PASSWORD=demo-password-2026`. The
   seed refuses to run without it.

### 0.2 Start from a clean, seeded database

```bash
npm run dev:seeded     # wipes the local database, migrates, seeds demo data, starts the app on :3000
```

Wait for `Ready` in the terminal, then open http://localhost:3000. Keep this terminal open: it is
the **server log**. To start over at any point, stop it (Ctrl+C) and run the same command again.

Use **two browser windows that do not share sign-ins** (a normal window and a private window, or
two browser profiles): an **approver window** and an **officer window**. Some steps use two
**tabs** in the same window.

### 0.3 Accounts

Every seeded account uses the password **`demo-password-2026`**. All emails end in
`@example.gov.sg`.

| Name                   | Email                          | Role                                                          |
| ---------------------- | ------------------------------ | ------------------------------------------------------------- |
| Pat Lim                | `pat.pmo@example.gov.sg`       | **PMO**                                                       |
| Sarah Tan              | `sarah.tan@example.gov.sg`     | Officer                                                       |
| Aisha Rahman           | `aisha.rahman@example.gov.sg`  | Officer                                                       |
| Rahim Osman            | `rahim.osman@example.gov.sg`   | Officer                                                       |
| Bryan Koh              | `bryan.koh@example.gov.sg`     | Officer                                                       |
| Nicole Chua            | `nicole.chua@example.gov.sg`   | Officer                                                       |
| Head Lim               | `head.lim@example.gov.sg`      | Approver at **Head**                                          |
| Deputy Director Faisal | `dd.faisal@example.gov.sg`     | Approver at **DD** (only in _Q4 Project Status_)              |
| Director Chen          | `director.chen@example.gov.sg` | Approver at **Director**                                      |
| Super Admin            | `superadmin@example.gov.sg`    | **Super admin**: password is `SUPER_ADMIN_PASSWORD` in `.env` |

To switch person: user menu (top right) → **Sign out**, then sign in as the next person.

### 0.4 What the seed creates

One group (_Project Reporting_: the five officers), one template (_Project Status_: `Go-live date`
Date, `Status` Dropdown On track / At risk / Delayed, `Budget` Currency, all required, and `Notes`
Text, optional), two open requests and one past request. Every worksheet reached its stage through
the real workflow.

**Q4 Project Status**: levels **Head → DD → Director**, deadline in 10 days.

| Officer | Project               | Starting stage                                                                                    |
| ------- | --------------------- | ------------------------------------------------------------------------------------------------- |
| Sarah   | HR Portal 2           | **Draft**: values filled, approvers chosen, not submitted                                         |
| Aisha   | HR Portal 3           | **In review · Head** (1 of 3), with a remark she wrote before submitting                          |
| Rahim   | Payroll Modernisation | **In review · DD** (2 of 3): Head Lim changed Budget to $2,450,000.00, left a remark and approved |
| Nicole  | Border Ops Radar      | **In review · Director** (3 of 3): Head and DD approved                                           |
| Bryan   | NGVTSS                | **Returned by DD**: "Confirm the go-live date with the vendor before this goes to the Director."  |

**Q4 Budget Confirmation**: levels **Head → Director**, deadline in 2 days.

| Officer | Project               | Starting stage                                                                                                            |
| ------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Sarah   | HR Portal 2           | **Approved** at both levels                                                                                               |
| Rahim   | Payroll Modernisation | **In review · Head** (1 of 2)                                                                                             |
| Bryan   | NGVTSS                | **In review · Director, Resubmitted**: the Director returned it, Bryan changed Budget to $6,150,000.00 and resubmitted it |

**Q3 Project Status**: levels **Head → DD → Director**, deadline a month ago, closed by the deadline
sweep.

| Officer | Project               | Final stage                                      |
| ------- | --------------------- | ------------------------------------------------ |
| Sarah   | HR Portal 2           | **Approved** at all three levels                 |
| Rahim   | Payroll Modernisation | **Auto-approved**: still with DD at the deadline |
| Bryan   | NGVTSS                | **Auto-approved**: filled in but never submitted |

Every officer chose the same approvers: **Head Lim** (Head), **Deputy Director Faisal** (DD) and
**Director Chen** (Director).

---

## Part 1 — Sign-in and where each role lands (7.1, 4.1)

| ID   | Steps                                                                                                     | Expected                                                                                                                                          |
| ---- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| N-01 | Signed out, open http://localhost:3000.                                                                   | You are sent to the sign-in page.                                                                                                                 |
| N-02 | Sign in as Pat with a wrong password. Then with `nobody@example.gov.sg` and any password.                 | Both times: "The email or password is not correct. Check them and try again." The email stays filled in; the password box is empty.               |
| N-03 | Sign in as **Pat**.                                                                                       | You land on **Requests**. The header shows Requests, Templates, Groups, Audit.                                                                    |
| N-04 | Sign out. Sign in as **Head Lim**.                                                                        | You land on **Reviews**. In the header, Reviews comes before Worksheets, and Reviews has a badge of **2**. The user menu lists the role Approver. |
| N-05 | Sign out. Sign in as **Bryan**.                                                                           | You land on **Worksheets**, which has a badge of **1** (his returned worksheet). The user menu lists the role Officer.                            |
| N-06 | As Bryan, type each of these after `localhost:3000` in the address bar: `/requests`, `/groups`, `/audit`. | Each shows "You do not have access to this page" with the app header still at the top.                                                            |
| N-07 | Sign out. Sign in as the **super admin**.                                                                 | You land on **Accounts**. The header shows Accounts and Audit only.                                                                               |

---

## Part 2 — The PMO's view of the seeded state (2.4, 2.5, 2.8, 4.5), as Pat

Sign in as **Pat** in the approver window.

| ID   | Steps                                                                                                       | Expected                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P-01 | **Requests**.                                                                                               | Three rows. Two **In progress**: _Q4 Project Status_ with 0 of 5 approved and 3 submitted, _Q4 Budget Confirmation_ with 1 of 3 approved and 3 submitted (a returned worksheet counts as with the officer, not submitted). _Q3 Project Status_ is **Completed**, 3 of 3 approved.                                                                                                                                                                                                                                                                                                                                                                                             |
| P-02 | Filter Deadline = **Due this week**, then **Reset**.                                                        | Only _Q4 Budget Confirmation_ (due in 2 days); Reset shows all three again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| P-03 | Open _Q4 Project Status_.                                                                                   | Labelled boxes: **Deadline** ("Due …"), **Template** `Project Status`, **Group** `Project Reporting`, **Approval levels** Head → DD → Director. Stat cards: Recipients **5**, Not submitted / returned **2**, In review **3**, Approved **0**. The **Master Worksheet** tab says "No approved worksheets yet."                                                                                                                                                                                                                                                                                                                                                                |
| P-04 | **Submission Tracking** tab.                                                                                | Five rows. The **Approval** column reads: Sarah "With the officer" / "Not submitted yet"; Aisha "Head (1 of 3)" / Head Lim; Rahim "DD (2 of 3)" / Deputy Director Faisal; Nicole "Director (3 of 3)" / Director Chen; Bryan "Returned by DD" / "With the officer". Under each, a bar with one segment per level: Aisha's has Head blue; Rahim's Head green, DD blue; Nicole's Head and DD green, Director blue; Bryan's Head green, DD orange; Sarah's all grey. Point at Rahim's bar: a tooltip lists "Head: Done, Head Lim, …", "DD: Now, Deputy Director Faisal", "Director: To come, Director Chen". Filter by status Returned: only Bryan. Search `payroll`: only Rahim. |
| P-05 | Click Rahim's row.                                                                                          | A read-only worksheet titled "Payroll Modernisation", with a "Due …" badge beside the status at the top right, and **Officer** Rahim Osman and **Last edited** Head Lim with the time. Budget shows **$2,450,000.00**. **Approval progress**: Head done (Head Lim, with the time), DD **Now** (Deputy Director Faisal), Director to come. No Submitted or outcome step. **There is no remarks panel**: remarks are private to the officer and approvers.                                                                                                                                                                                                                      |
| P-06 | Go back and click Sarah's row. Note her worksheet id: the last part of the address (used in A-01 and A-02). | Sarah's page shows her values and project, and Approval progress with every level to come.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| P-07 | **Requests** → _Q4 Budget Confirmation_.                                                                    | **Approval levels** Head → Director. Stat cards: Recipients **3**, Not submitted / returned **0**, In review **2**, Approved **1**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| P-08 | **Submission Tracking**.                                                                                    | Sarah "Approved" / "All 2 levels"; Rahim "Head (1 of 2)" / Head Lim; Bryan "Director (2 of 2)" / Director Chen, his status tagged **Resubmitted**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| P-09 | Click Bryan's row, and note his worksheet id from the address (used in A-03).                               | **Approval progress**: Head done (Head Lim), Director **Now**; his status is tagged **Resubmitted**. Budget shows **$6,150,000.00**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| P-10 | **Master Worksheet** tab.                                                                                   | One row: Sarah Tan, HR Portal 2, then Go-live date, Status On track, Budget **$1,250,000.00**, Notes blank. Only approved worksheets appear here.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| P-11 | Copy this request's ref: the part of the address after `/requests/` (e.g. `req_7k2m9q`). Keep it for A-05.  |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

---

## Part 3 — What each officer sees (3.1, 3.5, 4.5)

Use the officer window.

| ID   | Steps                                                                                       | Expected                                                                                                                                                                                                                                           |
| ---- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O-01 | Sign in as **Sarah**. **Worksheets**.                                                       | Stat cards: All requests **3**, Needs attention **0**, Drafts **1**, In review **0**. _Q4 Project Status_ is Draft ("With the officer"); _Q4 Budget Confirmation_ and _Q3 Project Status_ are Approved.                                            |
| O-02 | Open _Q4 Budget Confirmation_.                                                              | Read only. **Approval progress**: Head and Director each done with the approver's name and time; the status shows **Approved**.                                                                                                                    |
| O-03 | Sign in as **Rahim**. **Worksheets**.                                                       | All requests **3**, In review **2**. The **Approval** column shows "DD (2 of 3)" on _Q4 Project Status_ and "Head (1 of 2)" on _Q4 Budget Confirmation_.                                                                                           |
| O-04 | Open _Q4 Project Status_.                                                                   | Read only ("Submitted. Your approvers review it in turn."). **Last edited** shows Head Lim. The remarks panel shows Head Lim's remark "I corrected the budget to include the extra licences we agreed on.", labelled **Head**.                     |
| O-05 | Sign in as **Bryan**. **Worksheets**.                                                       | Needs attention **1**. _Q4 Project Status_ shows **Returned** ("Returned by DD") with a **New remark** tag. Status filter **Returned** leaves only that row.                                                                                       |
| O-06 | Do not open the returned worksheet yet (it is used in F-06). Open _Q4 Budget Confirmation_. | In review · Director, tagged **Resubmitted**, read only. The remarks panel shows, in order, Director Chen's return reason (labelled **Director**), then Bryan's own "Updated to the revised contract value of $6,150,000." (labelled **Officer**). |

---

## Part 4 — Approver queues and access (4.1, 4.2, 3.3)

Use the approver window.

| ID   | Steps                                                                                                                                                              | Expected                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q-01 | Sign in as **Head Lim**. **Reviews**.                                                                                                                              | Stat cards: Awaiting you **2**, With other levels **3**, With officer **2**, Due within 3 days **1**. Under **Active requests**, two grey request rows, soonest deadline first: _Q4 Budget Confirmation_ with a red **Due …** badge (2 days away) and "3 worksheets, 1 awaiting you", then _Q4 Project Status_ with an outlined **Due …** badge and "5 worksheets, 1 awaiting you". There is no Deadline column. Rahim's (_Q4 Budget Confirmation_) and Aisha's (_Q4 Project Status_) rows show **Awaiting you**; Nicole's _Q4 Project Status_ shows **With Director** and "3 of 3, Director Chen" under its bar. Sarah's _Q4 Project Status_ draft is listed as **With officer**, "Not submitted yet". Under **Past requests**, one closed grey row: _Q3 Project Status_ with a **Closed …** badge and "3 worksheets". |
| Q-02 | Status filter **Awaiting you**; then **With other levels**; then **With officer**; then **Approved**. (There is no Request filter: each request is its own group.) | Awaiting you: Rahim (_Q4 Budget Confirmation_) and Aisha (_Q4 Project Status_). With other levels: Bryan (_Q4 Budget Confirmation_), Rahim and Nicole (_Q4 Project Status_). With officer: Sarah (draft) and Bryan (returned), both _Q4 Project Status_. Approved: Sarah (_Q4 Budget Confirmation_).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Q-03 | Reset the filter. Open Nicole's _Q4 Project Status_.                                                                                                               | "Read only. It is not with you at the moment." No Approve or Return buttons, and no remark can be written. Approval progress: Head done, DD done, Director **Now**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Q-04 | Sign in as **Deputy Director Faisal**. **Reviews**.                                                                                                                | Only _Q4 Project Status_ under Active requests (he is not in _Q4 Budget Confirmation_'s chain). Awaiting you **1** (Rahim), With other levels **2** (Aisha, Nicole), With officer **2** (Sarah, Bryan), Due within 3 days **0**. Past requests: _Q3 Project Status_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Q-05 | Sign in as **Director Chen**. **Reviews**.                                                                                                                         | Awaiting you **2** (Bryan's _Q4 Budget Confirmation_, Nicole's _Q4 Project Status_), With other levels **3** (Rahim in both requests, Aisha), With officer **2** (Sarah, Bryan in _Q4 Project Status_), Due within 3 days **1** (Bryan's).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Q-06 | Click the grey **Q4 Project Status** row. Then search `bryan`. Then click the grey row again.                                                                      | One set of column headers stays at the top. The first click hides the request's worksheets and the chevron points right; the grey row stays, with its count. After the search it is still closed, now reading "1 worksheet", and _Q4 Budget Confirmation_ shows Bryan's other worksheet. The second click opens it. The list has no page footer: grouped lists are not paged. Clear the search.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Q-07 | Click Sarah's _Q4 Project Status_ row (the draft).                                                                                                                 | Nothing opens and the pointer does not change over the row: a draft opens only after its Officer submits it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Q-08 | Under **Past requests**, click the grey **Q3 Project Status** row. Click Sarah's row, go back, then click Bryan's.                                                 | The row opens, showing Sarah (Approved), Rahim and Bryan (Auto-approved). Sarah's worksheet opens read-only, with no Approve or Return buttons. Bryan's never was submitted, so it does not open. No row under Past requests has a checkbox.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| A-01 | Still as Director Chen, open `localhost:3000/reviews/<Sarah's worksheet id from P-06>`.                                                                            | "Page not found": the draft has never been submitted, so no approver can open it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| A-02 | In the officer window, sign in as **Aisha** and open `localhost:3000/worksheets/<Sarah's worksheet id>`.                                                           | "Page not found": officers only see their own worksheets.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| A-03 | Approver window: sign in as **Deputy Director Faisal** and open `localhost:3000/reviews/<Bryan's worksheet id from P-09>`.                                         | "Page not found": _Q4 Budget Confirmation_ has no DD level, so Faisal is not in its chain.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| A-04 | As Faisal, open `localhost:3000/requests`.                                                                                                                         | "You do not have access to this page".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| A-05 | Signed out (use a private window), open `localhost:3000/api/requests/<ref from P-11>/export`. Then sign in as Sarah and open it again.                             | Signed out: a 401 response whose body includes `"code":"unauthenticated"`. As Sarah (not PMO): 403 with `"code":"forbidden"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

---

## Part 5 — Walk the chain (3.3–3.6, 4.2–4.5)

The steps below move every worksheet on. Keep the approver window and the officer window side by
side.

### Head Lim: a private remark, an approval, a correction

| ID   | Steps                                                                                                                                                                                                                 | Expected                                                                                                                                                                                                                                                 |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-01 | Approver window: sign in as **Head Lim**, open Aisha's _Q4 Project Status_.                                                                                                                                           | The grid can be edited ("You can correct values while it is with you."). Aisha's remark "The budget includes the vendor change request approved in October." shows, labelled **Officer**. Buttons: **Approve and send to DD** and **Return to officer**. |
| F-02 | Write the remark `Checked against the finance report.` and send it (or press ⌘/Ctrl + Enter).                                                                                                                         | It shows with your name, "Head" and the time, with edit and delete buttons.                                                                                                                                                                              |
| F-03 | Officer window: sign in as **Aisha** and open _Q4 Project Status_.                                                                                                                                                    | Head Lim's new remark is **not** there: a remark stays private to its author until the worksheet changes hands.                                                                                                                                          |
| F-04 | Approver window: **Approve and send to DD**.                                                                                                                                                                          | A confirmation "Approve as Head?" says "It goes to DD for the next approval." with no remark box. **Approve** → "Approved and sent to DD". The page is now read only, and your remark can no longer be edited or deleted.                                |
| F-05 | Officer window: reload Aisha's worksheet.                                                                                                                                                                             | Head Lim's remark now shows. Approval progress: Head done (Head Lim, with the time), DD **Now**.                                                                                                                                                         |
| F-06 | Approver window: **Reviews** → open Rahim's _Q4 Budget Confirmation_ (due in 2 days) in **two tabs**. In tab 1 change Budget to `2500000` and press Tab; wait for **Autosaved**. In tab 2 change Status to `Delayed`. | Tab 1: the Budget shows **$2,500,000.00** and **Last edited** becomes Head Lim with the time. Tab 2: "This worksheet changed in another tab or window. Reload to continue." with a **Reload** button; the message stays until you close it. Close tab 2. |
| F-07 | In tab 1, look at the approve button, then click it and confirm.                                                                                                                                                      | It reads **Approve and send to Director**: this request has only Head and Director. → "Approved and sent to Director".                                                                                                                                   |

### Bryan: a returned worksheet goes straight back to the level that returned it

| ID   | Steps                                                                                                  | Expected                                                                                                                                                                                                                                                                     |
| ---- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-08 | Officer window: sign in as **Bryan**, open _Q4 Project Status_.                                        | A "Changes requested by DD" box quotes Faisal's reason and says it goes straight back to DD when you resubmit. The **New remark** tag clears. The grid can be edited, the approvers are shown as facts and cannot be changed. Approval progress: Head done, DD **Returned**. |
| F-09 | Change Go-live date to `30/09/2027` and press Tab.                                                     | It is accepted (dates are read day first, Singapore style) and the status goes to **Autosaved**.                                                                                                                                                                             |
| F-10 | Write the remark `The vendor confirmed 30 September 2027.` and send it. Then click **Resubmit to DD**. | "Resubmitted to DD". Status **In review · DD**, tagged **Resubmitted**. Approval progress: **Resubmitted** done, Head still done (its approval stands), DD **Now**.                                                                                                          |

### Faisal: approve twice, return once

| ID   | Steps                                                                                                                       | Expected                                                                                                                                                                                                              |
| ---- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-11 | Approver window: sign in as **Deputy Director Faisal**. **Reviews**.                                                        | Awaiting you **3**: Aisha (from F-04), Rahim, and Bryan (Resubmitted, from F-10).                                                                                                                                     |
| F-12 | Open Rahim's worksheet.                                                                                                     | **Last edited** shows Head Lim. Head Lim's remark about the budget is labelled **Head**. **Approve and send to Director** → confirm → "Approved and sent to Director".                                                |
| F-13 | Open Bryan's worksheet.                                                                                                     | Tagged Resubmitted. The remarks show, in order: Faisal's own return reason (**DD**), then Bryan's reply (**Officer**). **Approve and send to Director** → confirm.                                                    |
| F-14 | Open Aisha's worksheet. Click **Return to officer**, leave the reason empty, and click **Return to officer** in the dialog. | The dialog "Return to the officer?" says that when they resubmit, it comes straight back to you. It stays open; "Add a remark that explains what needs to change." shows under the reason box, which gets the cursor. |
| F-15 | Type `Explain the budget increase since Q3.` and click **Return to officer**.                                               | "Returned to officer". In **Reviews**, Aisha's row shows **With officer**, with "Returned by DD" under its bar.                                                                                                       |

### Director Chen: final approvals

| ID   | Steps                                                              | Expected                                                                                                                                                                                                 |
| ---- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-16 | Approver window: sign in as **Director Chen**. **Reviews**.        | Awaiting you **5**: Nicole, Rahim and Bryan (_Q4 Project Status_), Rahim and Bryan (_Q4 Budget Confirmation_). Due within 3 days **2** (the two _Q4 Budget Confirmation_ worksheets).                    |
| F-17 | Open Nicole's _Q4 Project Status_. Click **Approve (final)**.      | The confirmation says "This is the final approval: its values go into the PMO's Master Worksheet." **Approve** → "Approved. It goes to the PMO." Approval progress: every level done, then **Approved**. |
| F-18 | Approve (final) Bryan's and then Rahim's _Q4 Budget Confirmation_. | "Approved. It goes to the PMO." each time. Leave Rahim's and Bryan's _Q4 Project Status_ with you: they are used in Part 8.                                                                              |

### Sarah: a first submission

| ID   | Steps                                                                           | Expected                                                                                                                                                                                                                              |
| ---- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-19 | Officer window: sign in as **Sarah**, open _Q4 Project Status_.                 | Draft. **Submission details** shows the project HR Portal 2 and the three approvers, which can still be changed. Approval progress: Submitted **Now**, each level to come.                                                            |
| F-20 | Clear the Budget cell and type `abc` in it, press Tab, then **Submit to Head**. | Refused: a box at the top of the page, "One cell needs fixing before you can submit. It is highlighted in the worksheet.", lists "Budget must be an amount, such as $1,234.50". Click that line: the cursor jumps to the Budget cell. |
| F-21 | Type `$1,300,000` in Budget, press Tab, then **Submit to Head**.                | The Budget shows **$1,300,000.00**. "Submitted to Head". Status **In review · Head**, the grid is read only, and the approvers can no longer be changed.                                                                              |

---

## Part 6 — The PMO's view after the walkthrough (2.4, 2.8, 2.9), as Pat

Approver window: sign in as **Pat**.

| ID   | Steps                                                 | Expected                                                                                                                                                                                                                          |
| ---- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M-01 | **Requests**.                                         | _Q4 Budget Confirmation_ is **Completed**, 3 of 3 approved. _Q4 Project Status_ is In progress, 1 of 5 approved, 4 submitted (Aisha's returned worksheet is with her).                                                            |
| M-02 | **⋯** on _Q4 Budget Confirmation_.                    | View, **Download** (offered now that it is Completed) and Delete. Press Esc.                                                                                                                                                      |
| M-03 | Open _Q4 Budget Confirmation_ → **Master Worksheet**. | Three rows (Sarah, Rahim, Bryan), with PMC, Project, then Go-live date, Status, Budget, Notes. Rahim's Budget is $2,500,000.00 (Head Lim's correction in F-06); Bryan's $6,150,000.00. Search `NGVTSS`: only Bryan's row remains. |
| M-04 | **Download**.                                         | A file `Q4_Budget_Confirmation_<yyyymmdd>.xlsx` downloads. In Excel: PMC, Project, then the fields in template order, one row per worksheet. Budget cells are numbers formatted as dollars.                                       |
| M-05 | Open _Q4 Project Status_ → **Submission Tracking**.   | Sarah "Head (1 of 3)"; Aisha "Returned by DD"; Rahim and Bryan "Director (3 of 3)", Bryan tagged Resubmitted; Nicole "Approved" / "All 3 levels". **Master Worksheet** shows Nicole's line only.                                  |

---

## Part 7 — Launch another request on the seeded template and group (2.1, 2.2), as Pat

| ID   | Steps                                                                                                                                                               | Expected                                                                                                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L-01 | **Requests** → **New Request ▾** → **Use existing template** → _Project Status_.                                                                                    | **Request details** with the template first, the exercise name defaulting to `Project Status`, and **Approval levels** Head, DD, Director. A read-only preview with the PMC column first. |
| L-02 | Name it `Q1 Project Status`. In **Approval levels**, remove DD. Set **Deadline (days from today)** to `14`. Choose the group _Project Reporting_ and untick Nicole. | The levels read Head → Director. All five members are listed and four are ticked. The **Dataset preview** shows four **Blank** rows.                                                      |
| L-03 | **Launch request** → **Confirm & launch**.                                                                                                                          | The confirmation lists the name, the levels Head → Director, "4 selected" and the deadline with "11:59pm SGT". You land on the new request: Recipients 4, all Draft.                      |
| L-04 | Officer window: sign in as **Rahim** → **Worksheets** → open _Q1 Project Status_.                                                                                   | A blank Draft with two approver pickers (**1. Head**, **2. Director**). Rahim himself is never offered as an approver. Leave it.                                                          |

---

## Part 8 — Deadline automation (Epic 5)

The launch form cannot set a past deadline, so move _Q4 Project Status_'s deadline into the past
with SQL. Its worksheets are now: Sarah with Head, Aisha returned, Rahim and Bryan with the
Director, Nicole approved.

1. Officer window: sign in as **Aisha** and open _Q4 Project Status_ (returned to her).
2. In a **second terminal** (leave the app running in the first), run:

```bash
docker compose exec db psql -U xsemble -d xsemble -c \
  "update collation_requests set deadline_at = now() - interval '1 minute' where name = 'Q4 Project Status';"
```

It prints `UPDATE 1`.

| ID   | Steps                                                                                                                                       | Expected                                                                                                                                                                                             |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | Straight away, in Aisha's window, reload the page and try to edit a cell or write a remark.                                                 | The deadline badge at the top right reads "Closed …" in red; the cells and the remark box are locked. Locking happens at the deadline itself; it does not wait for the automatic run.                |
| D-02 | Approver window: sign in as **Director Chen** and open Rahim's _Q4 Project Status_.                                                         | No Approve or Return buttons.                                                                                                                                                                        |
| D-03 | In the second terminal run `npm run jobs:deadlines` (or wait a minute). Sign in as **Pat** → _Q4 Project Status_ → **Submission Tracking**. | Nicole: **Approved**. Sarah, Aisha, Rahim and Bryan: **Auto-approved** (in review at any level, or returned with values, are approved as they stand). The request shows **Completed**.               |
| D-04 | Look at the **Approval** column.                                                                                                            | Auto-approved rows say how far they got: Sarah "0 of 3 levels approved", Aisha "1 of 3", Rahim and Bryan "2 of 3". Click Rahim's row: Head and DD done, Director **Closed**, then **Auto-approved**. |
| D-05 | **Master Worksheet** tab.                                                                                                                   | Five rows; the four auto-approved ones carry an **Auto** badge.                                                                                                                                      |

No seeded worksheet is empty, so none becomes **Not submitted**. To see that, move _Q1 Project
Status_'s deadline the same way: its four blank drafts become **Not submitted**, are left out of
its Master Worksheet, and the request shows **Overdue**.

---

## Part 9 — Audit history (7.4)

| ID   | Steps                                            | Expected                                                                                                                                                                                                                                                            |
| ---- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U-01 | As **Pat**, **Audit**, filter by **Submission**. | Newest first: auto-approved at the deadline (actor **System**), the submissions, approvals and returns from Part 5 naming the level (e.g. "… as DD (2 of 3)"), Bryan's resubmission, and Head Lim's value edits naming the field (Budget). Each shows who and when. |
| U-02 | Search `Bryan`.                                  | Only events about Bryan's worksheets, back to the seed's own submissions and decisions.                                                                                                                                                                             |
| U-03 | Sign in as the **super admin** → **Audit**.      | Also shows **Account** events (sign-ins, sign-outs, the failed sign-ins from N-02), which Pat does not see.                                                                                                                                                         |

---

## Part 10 — Approve several at once (4.4), on a fresh seed

This part needs the starting state again: stop the app and run `npm run dev:seeded`. Use two tabs
in the approver window.

| ID   | Steps                                                                                                                                                                                         | Expected                                                                                                                                                                                                                                                                                                                  |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B-01 | Sign in as **Head Lim**. **Reviews**.                                                                                                                                                         | Only Rahim's _Q4 Budget Confirmation_ and Aisha's _Q4 Project Status_ rows have a checkbox; rows at other levels, with the officer or finished have none. The column header and each grey request row with such a worksheet have a checkbox. No bar at the bottom.                                                        |
| B-02 | Tick Aisha's checkbox. Then select **Clear selection**.                                                                                                                                       | Ticking does not open the worksheet. A bar appears at the bottom: "1 selected", **Clear selection**, **Approve 1**. Clearing unticks it and the bar goes.                                                                                                                                                                 |
| B-03 | Tick the grey **Q4 Project Status** row's checkbox, then the grey **Q4 Budget Confirmation** row's. Then type `rahim` in the search. Then select **Reset**.                                   | The first ticks Aisha's ("1 selected"); the second adds Rahim's, and the header checkbox is ticked too ("2 selected"). Searching clears the selection and the bar goes.                                                                                                                                                   |
| B-04 | Tick the header checkbox. In tab 2, open Rahim's _Q4 Budget Confirmation_ and **Return to officer** with the reason `Check the budget.`. Back in tab 1 (do not reload), select **Approve 2**. | Both are ticked; the bar says "2 selected". The confirmation is titled "Approve 2 worksheets?" and lists "Goes to DD": Aisha Rahman (Q4 Project Status, HR Portal 3), and "Goes to Director": Rahim Osman (Q4 Budget Confirmation, Payroll Modernisation).                                                                |
| B-05 | Select **Approve 2** in the confirmation.                                                                                                                                                     | An orange box above the list: "Approved 1 worksheet. 1 could not be approved.", listing "Rahim Osman, Q4 Budget Confirmation: This worksheet's status has changed. Reload to see where it is now." Aisha's row now reads **With DD**, "2 of 3, Deputy Director Faisal"; Awaiting you is **0** and the Reviews badge goes. |
| B-06 | Sign in as **Deputy Director Faisal**. **Reviews**. Tick the header checkbox, select **Approve 2**, then confirm.                                                                             | The confirmation lists Aisha's and Rahim's _Q4 Project Status_ under "Goes to Director". A toast says "Approved 2 worksheets."; both rows read **With Director**, "3 of 3, Director Chen", and Awaiting you is **0**.                                                                                                     |
| B-07 | As **Pat**, **Audit**, filter by **Submission**.                                                                                                                                              | Each approval from B-05 and B-06 is its own entry, worded like a single approval, e.g. "Approved Aisha Rahman's "Q4 Project Status" · HR Portal 3 as Head (1 of 3)". Rahim's return is there, and no approval of his _Q4 Budget Confirmation_.                                                                            |

## Part 11 — Automated checks

```bash
npm run check    # typecheck + lint + format:check + vitest (incl. the full workflow test on PGlite)
```

---

## Coverage by story

| Story                                | Tests                                           |
| ------------------------------------ | ----------------------------------------------- |
| 2.1 / 2.2 Launch, levels, preview    | L-01 – L-04                                     |
| 2.4 / 2.5 Cover page, tracking       | P-01 – P-09, M-01, M-05, D-03, D-04             |
| 2.8 / 2.9 Master Worksheet, download | P-10, M-02 – M-04, D-05                         |
| 3.1 Officer inbox                    | N-05, O-01, O-03, O-05                          |
| 3.2 Complete a worksheet             | F-09, F-20, F-21                                |
| 3.3 / 3.5 Remarks, privacy           | O-04, O-06, F-01 – F-05, F-08, F-10, F-13, P-05 |
| 3.4 / 3.6 Submit, resubmit           | F-08 – F-10, F-19 – F-21                        |
| 4.1 Review queue                     | N-04, Q-01 – Q-08, F-11, F-16                   |
| 4.2 Review, approver corrections     | Q-03, F-01, F-06, F-12                          |
| 4.3 Return                           | F-14, F-15                                      |
| 4.4 Approve                          | F-04, F-07, F-12, F-13, F-17, F-18, B-01 – B-07 |
| 4.5 Approval progress                | P-05, P-09, O-02, F-05, F-10, F-17, D-04        |
| 5.1 Deadline automation              | D-01 – D-05                                     |
| 7.1 Sign-in, landing pages           | N-01 – N-07                                     |
| 7.4 Audit                            | U-01 – U-03                                     |
| 7.5 Errors and recovery              | N-02, F-06, F-14, F-20, A-01 – A-05             |

Templates (Epic 1), groups (2.3, 2.11), pre-fill from Excel or an earlier request (2.6, 2.7,
2.10), deleting (1.7, 2.12) and account management (7.2, 7.3) are not part of the seeded flow.
[`USER_GUIDE.md`](USER_GUIDE.md) describes how to use them, and the files in
[`sample-data/`](sample-data/README.md) can be used to try the spreadsheet features.
