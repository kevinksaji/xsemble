# xSemble manual test plan

A walkthrough of every implemented feature, in an order where each part sets up data for the next.
Story numbers (e.g. 2.7) refer to [`PLAN.md`](PLAN.md). Each step has an **expected result**; if the
app does something else, note the test ID.

Budget about 2–3 hours for the whole plan. Parts 1–5 (about an hour) cover the core loop.

---

## 0. Setup

### 0.1 Start from a clean, seeded database

```bash
npm run dev:seeded     # resets the local Postgres, migrates, seeds, starts next dev on :3000
```

Open http://localhost:3000. To start over at any point, run the same command again.

Use **two browser profiles** (or one normal + one private window) so you can be signed in as two
people at once, e.g. an officer and their Approving Officer.

### 0.2 Accounts

All seeded accounts use the password **`demo-password-2026`** (`SEED_PASSWORD` in `.env`).

| Name                   | Email                          | What they do in this plan                                     |
| ---------------------- | ------------------------------ | ------------------------------------------------------------- |
| Pat Lim                | `pat.pmo@example.gov.sg`       | **PMO**: templates, groups, requests, audit                   |
| Sarah Tan              | `sarah.tan@example.gov.sg`     | Officer, HR Systems                                           |
| Aisha Rahman           | `aisha.rahman@example.gov.sg`  | Officer, HR Systems                                           |
| Rahim Osman            | `rahim.osman@example.gov.sg`   | Officer, HR Systems                                           |
| Bryan Koh              | `bryan.koh@example.gov.sg`     | Officer, Vessel Traffic                                       |
| Nicole Chua            | `nicole.chua@example.gov.sg`   | Officer, Border Ops                                           |
| Director Chen          | `director.chen@example.gov.sg` | Approving Officer                                             |
| Deputy Director Faisal | `dd.faisal@example.gov.sg`     | Approving Officer                                             |
| Super Admin            | `superadmin@example.gov.sg`    | **Super admin**: password is `SUPER_ADMIN_PASSWORD` in `.env` |

Only Pat has the PMO flag. "Officer" and "Approving Officer" are not account settings: they come from
who is assigned to which worksheet.

### 0.3 What the seed creates

- **Group** _Project Reporting_: Sarah, Aisha, Rahim, Bryan, Nicole.
- **Template** _Metrics_: `Uptime %` (Number, required), `Open tickets` (Number, required),
  `Trend` (Dropdown Up / Flat / Down, required).
- **Request** _Product Metrics Q3_: deadline 14 days ago, closed. Four worksheets Approved by their AO,
  Nicole's Auto-approved. This is the pre-fill source for 2.10.

### 0.4 Test files

All test files are in [`docs/sample-data/`](sample-data/) (see its README). Browsers open them from
there directly; nothing to create.

| File                   | Used in         |
| ---------------------- | --------------- |
| `template-import.csv`  | T-09, L-14–L-17 |
| `group-upload.csv`     | G-05            |
| `prefill-valid.csv`    | L-18            |
| `prefill-bad.csv`      | L-19            |
| `prefill-partial.csv`  | L-20            |
| `worksheet-import.csv` | W-16            |

---

## Part 1 — Sign-in, navigation and roles (7.1)

| ID   | Steps                                                                                                | Expected                                                                                                                      |
| ---- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| B-01 | Open http://localhost:3000 signed out.                                                               | Redirected to `/login`.                                                                                                       |
| B-02 | Sign in as Pat with a wrong password; then with an email that has no account.                        | Both: "The email or password is not correct. Check them and try again." The email stays filled in, the password is cleared.   |
| B-03 | Sign in as Pat correctly.                                                                            | Lands on **Requests**. Header: Requests, Templates, Groups, Audit.                                                            |
| B-04 | User menu (top right).                                                                               | Shows Pat's roles, **Change password** and **Sign out**.                                                                      |
| B-05 | Sign out, sign in as Sarah.                                                                          | Lands on **Worksheets**. Header has Worksheets and Reviews, no PMO items.                                                     |
| B-06 | As Sarah, type `/requests`, `/templates`, `/groups`, `/audit`, `/admin/accounts` in the address bar. | Each shows "You don't have access to this page".                                                                              |
| B-07 | Sign in as Director Chen.                                                                            | Lands on **Reviews**: he is the Approving Officer on four Q3 worksheets. Reviews comes before Worksheets in the header (4.1). |
| B-08 | Sign in as the super admin.                                                                          | Lands on **Accounts**. Header: Accounts, Audit. No Requests/Templates/Groups.                                                 |
| B-09 | Signed in as anyone, open `/login`.                                                                  | Redirected to your home page; the sign-in form only shows when signed out.                                                    |
| B-10 | **Sign out**, then press the browser's Back button.                                                  | Back on the sign-in page, not the previous page: the server session is gone.                                                  |

---

## Part 2 — Templates (Epic 1), as Pat

| ID   | Steps                                                                                                                                                                                        | Expected                                                                                                                                                                                                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T-01 | **Templates**. Type `ticket` in search.                                                                                                                                                      | _Metrics_ still shows: field names are searchable. Row shows `v1`, "3 fields", "Used by 1 request".                                                                                                                                                                                              |
| T-02 | **New template**. Leave the name blank, click **Save template**.                                                                                                                             | Refused: "Enter a template name". Three blank columns are shown to start with.                                                                                                                                                                                                                   |
| T-03 | Name it `metrics` (lower case) and save.                                                                                                                                                     | Refused: name already exists (names are unique ignoring case).                                                                                                                                                                                                                                   |
| T-04 | Name it `Risk Register`. Fill columns: `Risk` (Text, required), `Severity` (Dropdown, values `Low, Medium, High`), `Raised on` (Date). Delete the third blank column if you used only three. | The **Preview** below updates live and shows a locked **PMC** column first, then your columns with letters A, B, C…, a `*` on required fields and each type under the name.                                                                                                                      |
| T-05 | Change `Severity` to Dropdown but clear its values; try to save.                                                                                                                             | Refused: "Dropdown "Severity" needs at least one option".                                                                                                                                                                                                                                        |
| T-06 | Give two columns the same name (any case); try to save.                                                                                                                                      | Refused: duplicate field name.                                                                                                                                                                                                                                                                   |
| T-07 | Use the ↑ / ↓ buttons to reorder, and ✕ to remove a column. Type in the preview.                                                                                                             | Order and removal reflect in the preview. Text typed in the preview is not saved anywhere.                                                                                                                                                                                                       |
| T-08 | Fix everything and **Save template**.                                                                                                                                                        | Back on Templates, _Risk Register_ listed, `v1`.                                                                                                                                                                                                                                                 |
| T-09 | **New template → Import Excel** with `docs/sample-data/template-import.csv`.                                                                                                                 | Dialog: the first column (PMC) is not offered as a field. `Budget (SGD m)` → Number, `Status` → **Dropdown** (`On track`, `At risk`), `Go-live date` → Date, in file order. Rename one, untick one, change a type, tick Required. **Use these columns** fills the editor. Cancel without saving. |
| T-10 | On _Metrics_ → **⋯ → Duplicate**.                                                                                                                                                            | Editor titled "Copy template", name `Metrics (copy)`, a **Based on Metrics** badge, all three fields with their settings. Rename to `Metrics v2`, add a field, save. The library shows `Metrics v2 · Based on Metrics`; _Metrics_ is unchanged.                                                  |
| T-11 | On _Metrics v2_ → **⋯ → Edit**. Rename a field, save.                                                                                                                                        | "Template updated", version becomes `v2`.                                                                                                                                                                                                                                                        |
| T-12 | Open _Metrics v2_ → Edit in **two tabs**. Save in tab 1, then save in tab 2.                                                                                                                 | Tab 2 is refused: "Someone else saved this template while you were editing. Reload to see their changes."                                                                                                                                                                                        |
| T-13 | **⋯ → Launch** on _Metrics_.                                                                                                                                                                 | Opens New Request with _Metrics_ preselected (covered in Part 4).                                                                                                                                                                                                                                |

---

## Part 3 — Groups (2.3, 2.11), as Pat

| ID   | Steps                                                                                                          | Expected                                                                                                                                |
| ---- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| G-01 | **Groups**.                                                                                                    | _Project Reporting_ with its five members.                                                                                              |
| G-02 | **New group**. Leave the name blank and add nobody; **Create group**.                                          | Refused: "Enter a group name" and "Add at least one officer".                                                                           |
| G-03 | Name `project reporting`. Search `sarah` and pick Sarah Tan. Search `sarah` again.                             | Sarah is not offered a second time (she's already in the list). Saving is refused: group name already exists.                           |
| G-04 | Rename to `QA Team`. Search `Zed Example` (nobody matches) → add as a new person; leave the email blank; save. | Refused: "Enter a valid email for Zed Example". Type `zed@example.gov.sg` in the row's email box.                                       |
| G-05 | **Upload CSV or Excel** → `group-upload.csv`.                                                                  | Adds Test Officer One and Test Officer Two. "Some rows were skipped" lists row 3 (not a valid email) and row 4 (already listed, row 2). |
| G-06 | **Create group**.                                                                                              | "Group "QA Team" created". Zed, Test Officer One and Two now exist as **people without accounts** (see S-04).                           |
| G-07 | _QA Team_ → **⋯ → Edit**. Remove Test Officer Two, add Rahim, rename to `QA Team 2`. Save.                     | Saved; the members list reflects the change.                                                                                            |
| G-08 | Keep _QA Team 2_; it's deleted in X-03.                                                                        |                                                                                                                                         |

---

## Part 4 — Launching requests (2.1, 2.2, 2.6, 2.7, 2.10), as Pat

### L-A: Use existing template + pre-fill from an earlier request (2.10)

| ID   | Steps                                                                      | Expected                                                                                                                                                                                                                        |
| ---- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L-01 | **Requests → New Request ▾**.                                              | Three options: Use existing template, Copy existing template, Start from blank.                                                                                                                                                 |
| L-02 | **Use existing template**, pick _Metrics_.                                 | "What officers will see" preview: read-only grid, PMC column first. Exercise name defaults to `Metrics`.                                                                                                                        |
| L-03 | Rename to `Product Metrics Q4`. Set **Deadline (days from today)** to `7`. | The date picker moves to 7 days from today; "Closes at 11:59pm SGT on …" with the full month (e.g. "16 November 2026"). Past dates can't be picked.                                                                             |
| L-04 | Clear the exercise name.                                                   | "Before you continue" lists the problem; **Next** is disabled. Restore the name.                                                                                                                                                |
| L-05 | **Next: recipients and pre-fill**.                                         | Step 2. The breadcrumb's first-step link goes back with nothing lost (try it, then return).                                                                                                                                     |
| L-06 | Choose _Project Reporting_.                                                | All members listed; none ticked yet. Worksheets table empty → ticks fill it.                                                                                                                                                    |
| L-07 | **Pre-fill from** → _Product Metrics Q3_.                                  | All five officers are ticked automatically. The Worksheets table shows five rows (PMC, **Pre-filled**, Uptime %, Open tickets, Trend) with Q3's values. Search the table for `bryan`.                                           |
| L-08 | Untick Nicole.                                                             | "Before you launch": pre-fill needs the recipients to be exactly its officers, create a group first; "Not a selected recipient: Nicole Chua". Nicole's row shows **No recipient**. **Launch request** disabled. Re-tick Nicole. |
| L-09 | **Launch request**.                                                        | Confirmation: request name, "5 selected", deadline with 11:59pm SGT. **Confirm & launch** → lands on the new request's page.                                                                                                    |

### L-B: Copy existing template, add a column, launch to 4 of 5

| ID   | Steps                                                                                                                 | Expected                                                                                                                                                            |
| ---- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L-10 | **New Request → Copy existing template**, pick _Metrics_.                                                             | The builder opens with a copy, name `Metrics (copy)`, **Based on Metrics** badge.                                                                                   |
| L-11 | Name the template `Metrics + Risk`. Add `Risk level` (Dropdown `Low, Medium, High`) and `Notes` (Text, optional).     | The preview shows both new columns. The field type list offers Text, Number, Date and Dropdown only. The exercise name follows the template name until you edit it. |
| L-12 | **Next**. _Project Reporting_. Pre-fill dropdown: leave **Blank worksheet**. Tick everyone **except Nicole**. Launch. | Request launched with 4 worksheets. **Templates** now lists _Metrics + Risk_ (saved together with the request). _Metrics_ is unchanged.                             |
| L-13 | Start another Copy of _Metrics_, rename the template to `Metrics` (taken), go to step 2 and launch.                   | Refused: "A template with this name already exists", and **no template** is saved (check Templates).                                                                |

### L-C: Start from blank with Import Excel (2.6, 2.7)

| ID   | Steps                                                                                                              | Expected                                                                                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L-14 | **New Request → Start from blank → Import Excel** → `template-import.csv`.                                         | Dialog says the 5 data rows will pre-fill the request. `Status` is already suggested as a **Dropdown** with values `On track, At risk`; no manual change needed. **Use these columns**. |
| L-15 |                                                                                                                    | Template name becomes `template-import` (rename it `Project Health Check`). Toast: imported 3 columns and 5 rows.                                                                       |
| L-16 | **Next**, choose _Project Reporting_.                                                                              | The file's five officers are ticked for you; the table shows their Budget, Status, Go-live date as **Pre-filled**. Launch.                                                              |
| L-17 | Re-run L-14 but in the import dialog, delete `At risk` from the `Status` dropdown values, leaving only `On track`. | "Resolve these first" shows that rows have values that aren't an option; **Use these columns** disabled. Cancel the import and leave the page.                                          |

### L-D: Pre-fill from Excel with a saved template (2.7)

| ID   | Steps                                                                                                                  | Expected                                                                                                                                                                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L-18 | **New Request → Use existing → Metrics**. Under **Pre-fill data (optional)** → **Upload Excel** → `prefill-valid.csv`. | Accepted: "Read 5 rows from prefill-valid.csv", no warnings. **Next**, _Project Reporting_: all five officers are ticked and the Worksheets table shows five **Pre-filled** rows (e.g. Bryan Koh: 96.5, 35, Down).                              |
| L-19 | **New Request → Use existing → Metrics**. Under **Pre-fill data (optional)** → **Upload Excel** → `prefill-bad.csv`.   | "prefill-bad.csv can't be used" listing every problem: Uptime % not a number, Row 2 has no PMC, "Sarah Tan" on more than one row. Nothing is loaded.                                                                                            |
| L-20 | **Upload Excel** → `prefill-partial.csv`.                                                                              | Accepted: "Read 2 rows". Warning: `Colour` skipped, no column for `Trend`.                                                                                                                                                                      |
| L-21 | **Next**, _Project Reporting_.                                                                                         | Sarah and Aisha are ticked. Other members ticked by you produce "Not in prefill-partial.csv"; the pre-fill needs exactly Sarah and Aisha. Reload the page: the browser asks you to confirm leaving (in-app links don't ask). Nothing was saved. |

---

## Part 5 — Request cover page and tracking (2.4, 2.5, 2.1 add officers), as Pat

| ID   | Steps                                                                                 | Expected                                                                                                                                                                                                                                                 |
| ---- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-01 | **Requests**.                                                                         | Rows for Q3 (**Completed**, 5/5 approved), Product Metrics Q4, Metrics + Risk, Project Health Check (all **In progress**, 0/N approved, "0 submitted").                                                                                                  |
| R-02 | Filter Status = Completed; Deadline = Due this week; Sort by Request name; **Reset**. | Filters work; Reset restores all.                                                                                                                                                                                                                        |
| R-03 | **⋯** on Q3.                                                                          | View, **Download** (only offered once Completed), Delete.                                                                                                                                                                                                |
| R-04 | Open _Product Metrics Q4_.                                                            | Header: name, In progress badge, due date, `Metrics (v1)`, group name, description. Stat cards: Recipients 5, Not submitted / returned 5, Awaiting 0, Approved 0. Tabs: Master Worksheet (empty: "No approved worksheets yet.") and Submission Tracking. |
| R-05 | **Submission Tracking**.                                                              | 5 rows: Officer + department, Project "—", Approving Officer "—", Draft, Last submitted "—". Filter by status; search `aisha`.                                                                                                                           |
| R-06 | Click Bryan's row.                                                                    | Read-only worksheet titled by the request (no project yet), officer and due date beneath, pre-filled values, remarks panel without a composer.                                                                                                           |
| R-07 | Open _Metrics + Risk_ → **Add officers**.                                             | Only Nicole can be ticked; the four already in the request are shown as unavailable. Add her.                                                                                                                                                            |
| R-08 |                                                                                       | "Recipients" is now 5; Nicole's worksheet is Draft and blank.                                                                                                                                                                                            |

---

## Part 6 — Officer worksheets (Epic 3, 6.1)

### Sarah: the happy path (as Sarah)

| ID   | Steps                                                                                                                                                 | Expected                                                                                                                                                               |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W-01 | **Worksheets**.                                                                                                                                       | Three rows (Q4, Metrics + Risk, Project Health Check) plus Q3 as closed. Stat cards for All / Needs attention / Drafts / Awaiting review. Project shows "Not set yet". |
| W-02 | Try the filters (Returned, Draft…), Deadline (Due this week, Overdue), and Sort (Earliest deadline, Latest deadline, Oldest submitted, Request name). | Each filters or sorts as named.                                                                                                                                        |
| W-03 | Open _Product Metrics Q4_.                                                                                                                            | PMC column shows "Sarah Tan", locked. Values pre-filled from Q3 (99.9, 12, Up). Status Draft.                                                                          |
| W-04 | Change Open tickets to `10`, wait ~2 s.                                                                                                               | "Unsaved changes" → "Saving…" → **Autosaved**. Reload: the value stays.                                                                                                |
| W-05 | Type `1.` in Uptime % and press Tab.                                                                                                                  | Moves to the next cell; the value is committed on Tab/blur, not mid-typing.                                                                                            |
| W-06 | In Excel or Numbers, copy three cells in a row (e.g. `99.8  11  Flat`), click Uptime %, paste.                                                        | All three cells fill from the focused cell rightwards.                                                                                                                 |
| W-07 | **Submit to AO** with no project and no AO.                                                                                                           | "Enter your project and choose your Approving Officer before submitting".                                                                                              |
| W-08 | Project `HR Portal 2`. Approving Officer: search `sarah`.                                                                                             | Sarah herself is not offered. Search `chen` → pick Director Chen.                                                                                                      |
| W-09 | **Submit to AO**.                                                                                                                                     | "Submitted to your Approving Officer". Status **Awaiting review**, grid read-only, the AO picker is now fixed.                                                         |

### Aisha: validation, remarks and a return (as Aisha)

| ID   | Steps                                                                                          | Expected                                                                                  |
| ---- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| W-10 | Open _Product Metrics Q4_. Clear `Trend`. Set project `HR Portal 3`, AO Director Chen. Submit. | Refused: "Fix 1 issue before submitting"; the Trend cell is highlighted; hover shows why. |
| W-11 | Type `abc` in Uptime %. Submit.                                                                | Highlighted as not a number. Fix both cells.                                              |
| W-12 | In the remarks panel, write "Uptime dipped in August due to migration." Send.                  | Shows with your name and time, with edit (pencil) and delete (bin) buttons. Edit it once. |
| W-13 | Write a second remark but don't send; reload.                                                  | The unsent text is still there ("Draft saved on this browser"). Send or clear it.         |
| W-14 | **Submit to AO**.                                                                              | Awaiting review. Your remarks can no longer be edited.                                    |

### Rahim and Bryan: other paths

| ID   | Steps                                                                                               | Expected                                                                                                                                                                                              |
| ---- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W-15 | As Rahim, open _Metrics + Risk_ (blank). **Submit to AO** with no values.                           | "The worksheet is empty. Fill it in before you submit." shown above the grid (after project/AO are set).                                                                                              |
| W-16 | **Import Excel** → `worksheet-import.csv`.                                                          | Worksheet filled from row 3 (99.5, 4, Up, Medium). "Some of the file was not imported" lists Row 2's invalid value and that a worksheet holds one set of values. Notes has no column and stays empty. |
| W-17 | **Import Excel** again and pick a file that is not .xlsx or .csv (any PDF), then one over 10 MB.    | Refused at once, before uploading: "This type of file cannot be read. Upload an Excel (.xlsx) or CSV (.csv) file." and "The file is too large. Upload a file under 10 MB."                            |
| W-18 | Set project `Payroll Modernisation`, AO **Deputy Director Faisal**, submit.                         | Awaiting review.                                                                                                                                                                                      |
| W-19 | As Bryan, open _Product Metrics Q4_ in **two tabs**. Edit in tab 1 (autosaves), then edit in tab 2. | Tab 2: "This worksheet changed in another tab or window. Reload to continue." stays on screen with a **Reload** button. Leave Bryan's worksheet as a pre-filled Draft (used in D-02).                 |

---

## Part 7 — Review and approval (Epic 4)

| ID   | Steps                                                              | Expected                                                                                                                                                                    |
| ---- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V-01 | Sign in as **Director Chen**.                                      | Lands on **Reviews**; the Reviews header item has a badge of 2.                                                                                                             |
| V-02 | Reviews list.                                                      | Sarah's and Aisha's Q4 worksheets **Awaiting review**, plus his four approved Q3 ones. Status filter Awaiting review leaves the two; the Request filter narrows by request. |
| V-03 | Open Aisha's.                                                      | Read-only grid ("To correct anything, return it to the officer"). Her remark from W-12 (edited) is visible.                                                                 |
| V-04 | **Return to officer** with an empty remark.                        | The confirm button is disabled: a remark is required.                                                                                                                       |
| V-05 | Remark "Please explain the ticket count." → **Return to officer**. | Back on Reviews; Aisha's shows Returned.                                                                                                                                    |
| V-06 | Open Sarah's → **Approve submission** (no remark).                 | "Submission approved".                                                                                                                                                      |
| V-07 | As **Aisha**, **Worksheets**.                                      | Q4 shows **Returned** and a **New remark** badge; the header badge counts it.                                                                                               |
| V-08 | Open it.                                                           | "Changes requested" alert quoting Director Chen's remark; the badge clears. Grid editable again; AO picker locked to Director Chen.                                         |
| V-09 | Change Open tickets, add a remark replying, **Resubmit to AO**.    | "Resubmitted to your Approving Officer".                                                                                                                                    |
| V-10 | As **Director Chen**, open Aisha's again.                          | Shows Awaiting review with a **Resubmitted** tag; full remark history in order. Approve.                                                                                    |
| V-11 | As **Deputy Director Faisal**, Reviews.                            | Only Rahim's _Metrics + Risk_ worksheet. Open it and approve.                                                                                                               |

---

## Part 8 — Master Worksheet and download (2.8, 2.9), as Pat

| ID   | Steps                                  | Expected                                                                                                                                  |
| ---- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| M-01 | **Requests** → _Product Metrics Q4_.   | Progress 2/5 approved, "2 submitted".                                                                                                     |
| M-02 | **Master Worksheet** tab.              | Two lines (Sarah, Aisha): `#`, PMC, Project, Uptime %, Open tickets, Trend. Only approved worksheets. Search `Portal 3`.                  |
| M-03 | **Download**.                          | `Product_Metrics_Q4_<yyyymmdd>.xlsx`. Opens with columns PMC, Project, then the fields in template order; one row per approved worksheet. |
| M-04 | _Metrics + Risk_ → Master → Download.  | Rahim's row with his Risk level; Notes is blank.                                                                                          |
| M-05 | Tracking tab → open Sarah's worksheet. | Title is her project "HR Portal 2"; Approving Officer, Last submitted and **Approved** time shown.                                        |

---

## Part 9 — Deadline automation (Epic 5)

The launch form won't accept a past deadline, so move one with SQL. The app sweeps every 60 s in dev.

```bash
docker compose exec db psql -U xsemble -d xsemble -c \
  "update collation_requests set deadline_at = now() - interval '1 minute' where name in ('Product Metrics Q4','Metrics + Risk');"
npm run jobs:deadlines    # or just wait up to a minute
```

| ID   | Steps                                                          | Expected                                                                                                                                                  |
| ---- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | Before the sweep runs, as Bryan, try to edit his Q4 worksheet. | Locked immediately: "The deadline has passed — this worksheet is locked". Locking doesn't wait for the sweep.                                             |
| D-02 | After the sweep, as Pat, open _Product Metrics Q4_ → Tracking. | Sarah, Aisha: **Approved**. Rahim, Bryan, Nicole (pre-filled, never submitted): **Auto-approved** as filled, project blank. Request status **Completed**. |
| D-03 | Master Worksheet.                                              | Five lines; auto-approved ones carry an **Auto** badge and an empty Project.                                                                              |
| D-04 | _Metrics + Risk_ → Tracking.                                   | Rahim: Approved. Sarah, Aisha, Bryan, Nicole (blank drafts): **Not submitted**, and absent from the Master Worksheet. Request shows **Overdue**.          |
| D-05 | As Faisal or Chen, open any worksheet in these requests.       | No Approve / Return buttons; remarks are closed.                                                                                                          |
| D-06 | **Audit**, filter Submission.                                  | "Auto-approved … at the deadline" and "Marked not submitted …" events, actor **System**.                                                                  |

---

## Part 10 — Deleting (2.11, 2.12), as Pat

| ID   | Steps                                                          | Expected                                                                                                                                                      |
| ---- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X-01 | **Requests → ⋯ on Project Health Check → Delete**.             | Confirmation names the 5 worksheets, that remarks and uploaded files go too, and that it can't be undone. Confirm.                                            |
| X-02 |                                                                | The request is gone from Requests and from every officer's Worksheets. **Templates** still lists _Project Health Check_.                                      |
| X-03 | **Groups → ⋯ on QA Team 2 → Delete**.                          | Confirmation says launched requests keep their worksheets but can't add officers from it. Confirm.                                                            |
| X-04 | Delete _Metrics + Risk_ from its own page (**Delete** button). | Confirmation counts 5 worksheets "including 1 approved worksheet…". After confirming you land on Requests. Rahim's uploaded file is removed from `./uploads`. |

---

## Part 11 — Audit history (7.4)

| ID   | Steps                               | Expected                                                                                                                                                                                                                                               |
| ---- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| U-01 | As Pat, **Audit**.                  | Paged list, newest first: template create/duplicate/update, group create/update/delete, request launch (with the pre-fill source), add officers, submit, return, resubmit, approve, auto-approve, not submitted, request delete. Who and when on each. |
| U-02 | Filter by type; search for `Aisha`. | Filters and search work; the URL keeps `?type=`. Pat has no **Account** filter.                                                                                                                                                                        |
| U-03 | As the super admin, **Audit**.      | Also shows **Account** events: sign-ins, sign-outs, failed sign-ins, password set, reset links, PMO changes.                                                                                                                                           |

---

## Part 12 — Accounts and passwords (7.2, 7.3), as the super admin

| ID   | Steps                                                                                                               | Expected                                                                                                                                                                                                                                           |
| ---- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S-01 | **Accounts**.                                                                                                       | Everyone in the people directory: the seeded users **Active**, and Zed / Test Officer One / Two (from G-04, G-05) with no account.                                                                                                                 |
| S-02 | ⋯ on Test Officer One → **Activate account**.                                                                       | Dialog prefilled with their name and email. Tick **PMO** if you like. Creates a **one-time setup link** (72 h), shown once with a copy button. Status **Setup pending**.                                                                           |
| S-03 | Open the link in a private window. Enter an 11-character password.                                                  | Refused: at least 12 characters. Enter a valid one twice.                                                                                                                                                                                          |
| S-04 |                                                                                                                     | Redirected to sign-in ("password set"). Sign in as `test.one@example.gov.sg`. If granted PMO, lands on Requests. Now selectable as an Approving Officer (W-08 search).                                                                             |
| S-05 | Re-open the same setup link.                                                                                        | "This link has expired or has already been used. Ask your administrator for a new one."                                                                                                                                                            |
| S-06 | **New account**: a new name and email, no PMO.                                                                      | New person + pending account + setup link.                                                                                                                                                                                                         |
| S-07 | Toggle **PMO** on Sarah, then off.                                                                                  | "PMO granted" / "PMO removed". While on, Sarah sees the PMO screens after reloading.                                                                                                                                                               |
| S-08 | ⋯ on Bryan → **Disable account** → confirm.                                                                         | Status Disabled. Bryan's open sessions end; signing in as Bryan fails. ⋯ → **Enable account** restores him.                                                                                                                                        |
| S-09 | ⋯ on an active user → **Reset link**.                                                                               | A one-time reset link; using it sets a new password and signs that user's other sessions out.                                                                                                                                                      |
| S-10 | ⋯ on the super admin.                                                                                               | Can't be disabled or given PMO.                                                                                                                                                                                                                    |
| S-11 | In a terminal: `npm run admin:reset-password`.                                                                      | Prints a one-time reset link for the super admin (7.3).                                                                                                                                                                                            |
| S-12 | As Sarah, user menu → **Change password**. Wrong current password; then a new one equal to the current; then valid. | "This is not your current password. Check it and try again." under Current password, with focus moved there; "Your new password needs to be different from your current one."; success, and Sarah's other sessions (other browser) are signed out. |

---

## Part 13 — Security and access checks

| ID   | Steps                                                                                                                          | Expected                                                                                                                                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S-20 | As Aisha, take the URL of Sarah's worksheet (`/worksheets/<id>`, e.g. from Pat's tracking view → change the path) and open it. | Not found: officers only see their own worksheets.                                                                                                                                                                                      |
| S-21 | As Sarah, open `/reviews/<id of her own worksheet>`.                                                                           | Not found: she isn't its AO.                                                                                                                                                                                                            |
| S-22 | Signed out, open `/api/requests/<ref>/export`.                                                                                 | 401 with an `application/problem+json` body (`"code": "unauthenticated"`). As Sarah (not PMO), the export returns 403 (`"code": "forbidden"`).                                                                                          |
| S-23 | Sign in as **Deputy Director Faisal** with a wrong password 5 times, then with the correct one.                                | Every attempt, including the correct one while locked, says "The email or password is not correct…": the reply never reveals the lock. Event "account locked" in the super admin's Audit. Run last, or `npm run dev:seeded` afterwards. |
| S-24 | `curl -s localhost:3000/api/health` and `/api/health/ready`; then `npm run db:down` and repeat.                                | Both `{"status":"ok"}`. With the database down, `/api/health` is still ok and `/ready` returns 503 (`"code": "unavailable"`).                                                                                                           |

---

## Part 13b — Errors and recovery (7.5)

| ID   | Steps                                                                                                 | Expected                                                                                                                                                    |
| ---- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E-01 | As Pat, **Templates → New**: leave a column unnamed and give a Dropdown no values. **Save template**. | Errors under each input, a summary "Fix these before saving" whose items move focus to the input, and focus on the first problem. No toast.                 |
| E-02 | As Sarah, open a Draft worksheet. Clear Project, **Submit to AO**.                                    | "Enter your project and choose your Approving Officer before you submit." above the grid; "Enter your project." under Project, which takes focus.           |
| E-03 | Type `abc` in a Number cell, fill the rest, submit.                                                   | The summary lists the cell's problem as a link that focuses the cell; a screen reader reads the message on the cell.                                        |
| E-04 | As Pat, **Groups → New group** with an existing group's name.                                         | "A group with this name already exists. Choose a different name." under Group name, with focus there. No toast.                                             |
| E-05 | Open a Draft worksheet, turn the network off (browser dev tools → Offline), edit a cell.              | "xSemble could not be reached. Check your connection, then try again." stays until closed; the status shows Not saved. Back online, the next edit saves.    |
| E-06 | Open `/requests/req_doesnotexist`.                                                                    | "Page not found" under the app header, with **Go to my home page**.                                                                                         |
| E-07 | As Sarah (not PMO), open `/groups`.                                                                   | "You do not have access to this page" under the app header.                                                                                                 |
| E-08 | Stop the database (`npm run db:down`) and load any app page.                                          | "Something went wrong" with a reference and **Try again**. The same reference is in the server log (`"digest"`). Start the database and Try again recovers. |

---

## Part 14 — Automated checks

```bash
npm run check    # typecheck + lint + format:check + vitest (incl. a full workflow test on PGlite,
                 # and copy checks for every error message and UI string)
npm test         # tests only
```

---

## Coverage by story

| Story                                | Tests                          |
| ------------------------------------ | ------------------------------ |
| 1.1 Choose how to create             | L-01, L-02, L-10, L-14, T-02   |
| 1.2 Create from blank                | T-02 – T-08                    |
| 1.3 Field types, PMC column          | T-04, T-05, L-11               |
| 1.4 / 1.6 Copy / duplicate           | T-10, L-10 – L-12              |
| 1.5 Edit (versioning, frozen copy)   | T-11, T-12, R-04               |
| 2.1 Launch, deadline, add officers   | L-01 – L-13, R-07, R-08        |
| 2.2 Preview before launch            | L-02, L-07, L-08, L-09         |
| 2.3 / 2.11 Groups                    | G-01 – G-08, X-03              |
| 2.4 / 2.5 Cover page, tracking       | R-01 – R-06, M-05              |
| 2.6 Fields from Excel headers        | T-09, L-14, L-17               |
| 2.7 Pre-fill from Excel              | L-14 – L-21                    |
| 2.8 / 2.9 Master Worksheet, download | M-01 – M-04, D-03              |
| 2.10 Pre-fill from earlier request   | L-07, L-08                     |
| 2.12 Delete a request                | X-01, X-02, X-04               |
| 3.1 Officer inbox                    | W-01, W-02, V-07               |
| 3.2 Complete a worksheet             | W-03 – W-06, W-19              |
| 3.3 / 3.5 Remarks                    | W-12 – W-14, V-03, V-07 – V-10 |
| 3.4 / 3.6 Submit, resubmit           | W-07 – W-11, W-15, V-09        |
| 4.1 – 4.4 Review, return, approve    | V-01 – V-11                    |
| 5.1 Deadline automation              | D-01 – D-06                    |
| 6.1 Officer Excel import             | W-16, W-17                     |
| 7.1 Sign-in, sessions                | B-01 – B-10, S-08, S-12, S-23  |
| 7.2 / 7.3 Accounts, recovery         | S-01 – S-12                    |
| 7.4 Audit                            | U-01 – U-03, D-06              |
| 7.5 Errors and recovery              | E-01 – E-08, W-17, W-19, S-24  |

## Known gaps to keep in mind

- **Dropdown detection needs repetition.** A column is suggested as a Dropdown only when it has at
  least 4 filled cells and each distinct value appears about twice on average, so a short column of
  mostly different values is suggested as Text. `template-import.csv` is built to pass.
- **On Kubernetes, statuses change on the CronJob's next run** (every five minutes). Worksheets
  lock at 11:59pm SGT regardless.
- **A header flagged "unsupported"** in the Excel import (e.g. `#N/A`) is excluded by default, but
  can be ticked back in without renaming it.
