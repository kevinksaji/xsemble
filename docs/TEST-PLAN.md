# xSemble manual test plan

A walkthrough of every feature, in an order where each part sets up the data the next part needs.
**Do the parts in order and do not skip steps**: later steps rely on what earlier ones created.

- Each row has an **ID**, the **steps** to do, and the **expected** result. If the app does
  something else, write down the ID and what you saw.
- Story numbers (e.g. 2.7) refer to [`PLAN.md`](PLAN.md).
- Text in quotes is what the screen should say, word for word.
- **Bold** words are buttons, links, tabs or menu items to click.
- "⋯" is the actions menu at the end of a table row.

Budget about 2–3 hours for the whole plan. Parts 1–5 (about an hour) cover the core loop.

---

## 0. Setup

### 0.1 Before you start

1. Docker Desktop is running.
2. Node 26 is active (`node -v` prints `v26…`) and `npm install` has been run.
3. `.env` exists (copy `.env.sample` if not) and contains `SEED_PASSWORD=demo-password-2026`.
   Without it the seeded accounts have no password.

### 0.2 Start from a clean, seeded database

```bash
npm run dev:seeded     # wipes the local database, migrates, seeds demo data, starts the app on :3000
```

Wait for `Ready` in the terminal, then open http://localhost:3000. Keep this terminal open: it is
the **server log**, used in E-08. To start over at any point, stop it (Ctrl+C) and run the same
command again.

Use **two browser windows that do not share sign-ins** (for example a normal window and a private
window, or two browser profiles) so you can be signed in as two people at once. Some steps (T-12,
W-19) also use two **tabs** in the same window.

### 0.3 Accounts

All seeded accounts use the password **`demo-password-2026`**.

| Name                   | Email                          | Role in this plan                                             |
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

Only Pat has the PMO role. "Officer" and "Approving Officer" (AO) are not account settings: they
come from who is assigned to which worksheet.

To switch person: user menu (top right) → **Sign out**, then sign in as the next person.

### 0.4 What the seed creates

- **Group** _Project Reporting_: Sarah, Aisha, Rahim, Bryan, Nicole.
- **Template** _Metrics_: `Uptime %` (Number, required), `Open tickets` (Number, required),
  `Trend` (Dropdown Up / Flat / Down, required).
- **Request** _Product Metrics Q3_: deadline 14 days ago, closed. Sarah's, Aisha's, Rahim's and
  Bryan's worksheets were approved by Director Chen; Nicole's (AO Deputy Director Faisal) was
  auto-approved. It is the pre-fill source in L-07.
- **Template** _Readiness Check_: `Go-live date` (Date, required), `Status` (Dropdown On track /
  At risk / Delayed, required), `Notes` (Text).
- **Request** _Q4 Readiness Check_: deadline in 14 days, sent to Sarah only. Her worksheet is a
  Draft with no project and no Approving Officer, so you can try an officer's first submission
  (3.4) without launching anything. The plan does not otherwise use it.

### 0.5 Test files

All test files are in [`docs/sample-data/`](sample-data/) (its README explains each one). When a
step says to upload a file, pick it from that folder in the file picker.

| File                   | Used in           |
| ---------------------- | ----------------- |
| `template-import.csv`  | T-09, L-14 – L-17 |
| `group-upload.csv`     | G-05              |
| `prefill-valid.csv`    | L-18              |
| `prefill-bad.csv`      | L-19              |
| `prefill-partial.csv`  | L-20              |
| `worksheet-import.csv` | W-16              |

W-17 also needs a file over 10 MB. Create one now:

```bash
head -c 11000000 /dev/zero > ~/Desktop/too-big.csv
```

---

## Part 1 — Sign-in, navigation and roles (7.1)

| ID   | Steps                                                                                                                                      | Expected                                                                                                                                         |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| B-01 | Signed out, open http://localhost:3000.                                                                                                    | You are sent to the sign-in page (`/login`).                                                                                                     |
| B-02 | Sign in as Pat with a wrong password. Then sign in with `nobody@example.gov.sg` and any password.                                          | Both times: "The email or password is not correct. Check them and try again." The email you typed is still filled in; the password box is empty. |
| B-03 | Sign in as Pat with the correct password.                                                                                                  | You land on **Requests**. The header shows Requests, Templates, Groups, Audit.                                                                   |
| B-04 | Open the user menu (top right).                                                                                                            | It shows Pat's roles, **Change password** and **Sign out**.                                                                                      |
| B-05 | Sign out. Sign in as Sarah.                                                                                                                | You land on **Worksheets**. The header shows Worksheets and Reviews, and no PMO items.                                                           |
| B-06 | As Sarah, type each of these after `localhost:3000` in the address bar: `/requests`, `/templates`, `/groups`, `/audit`, `/admin/accounts`. | Each shows "You do not have access to this page" with the app header still at the top.                                                           |
| B-07 | Sign out. Sign in as Director Chen.                                                                                                        | You land on **Reviews** (he is the AO on four Q3 worksheets). In the header, Reviews comes before Worksheets (4.1).                              |
| B-08 | Sign out. Sign in as the super admin.                                                                                                      | You land on **Accounts**. The header shows Accounts and Audit only.                                                                              |
| B-09 | While signed in, open `localhost:3000/login`.                                                                                              | You are sent back to your home page; the sign-in form only shows when you are signed out.                                                        |
| B-10 | **Sign out**, then press the browser's Back button.                                                                                        | You stay on (or return to) the sign-in page, not the page you were on: the session has ended on the server.                                      |

---

## Part 2 — Templates (Epic 1), as Pat

Sign in as **Pat**.

| ID   | Steps                                                                                                                                                        | Expected                                                                                                                                                                                                                                                                                                                                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T-01 | Click **Templates**. Type `ticket` in the search box.                                                                                                        | _Metrics_ still shows (field names are searchable). Its row shows `v1`, "3 fields" and "1 request" under Used by.                                                                                                                                                                                                                                     |
| T-02 | Clear the search. Click **New template**. Without typing anything, click **Save template**.                                                                  | The editor starts with three blank columns. Nothing is saved, and no pop-up message appears. At the top of the page, above Template name, a box titled "Fix these before saving" lists "Enter a template name" and "Column A needs a name" (and B, C). Each problem also shows under its box, and the cursor moves to the first one.                  |
| T-03 | Type `metrics` (lower case) as the name, name the three columns `a`, `b`, `c`, and save.                                                                     | Refused: "A template with this name already exists. Choose a different name." under the name (names are unique, ignoring case).                                                                                                                                                                                                                       |
| T-04 | Change the name to `Risk Register`. Set the columns to: `Risk` (Text, tick Required), `Severity` (Dropdown, values `Low, Medium, High`), `Raised on` (Date). | The **Preview** below updates as you type: a locked **PMC** column first, then your columns lettered A, B, C, a `*` on required fields, and each column's type under its name.                                                                                                                                                                        |
| T-05 | Clear all of `Severity`'s values. Save.                                                                                                                      | Refused: `Dropdown "Severity" needs at least one option`. Type `Low, Medium, High` back in.                                                                                                                                                                                                                                                           |
| T-06 | Rename `Raised on` to `risk` (same as the first column, different case). Save.                                                                               | Refused: `Duplicate field name "risk"`. Rename it back to `Raised on`.                                                                                                                                                                                                                                                                                |
| T-07 | Use a column's ↑ / ↓ buttons to reorder, and **Add field** then its ✕ to add and remove a column. Type something into a cell of the preview.                 | The preview follows every change. What you type in the preview is not saved anywhere.                                                                                                                                                                                                                                                                 |
| T-08 | Make sure the three columns are as in T-04, then **Save template**.                                                                                          | You are back on Templates; _Risk Register_ is listed with `v1`.                                                                                                                                                                                                                                                                                       |
| T-09 | **New template** → **Import columns from Excel** → `template-import.csv`.                                                                                    | A dialog lists the columns. The first column (PMC) is not offered as a field. `Budget (SGD m)` is suggested as Number, `Status` as **Dropdown** (`On track`, `At risk`), `Go-live date` as Date, in file order. Rename one, untick one, change a type, tick Required, then **Use these columns**: the editor fills in. Leave the page without saving. |
| T-10 | On _Metrics_ → **⋯** → **Duplicate**.                                                                                                                        | The editor is titled "Copy template", the name is `Metrics (copy)`, and all three fields keep their settings. Nothing on the page names the original template. Rename it `Metrics v2`, add a field (any name), save. The list shows _Metrics v2_ with `v1` and no mention of _Metrics_; _Metrics_ is unchanged.                                       |
| T-11 | On _Metrics v2_ → **⋯** → **Edit**. Rename a field and save.                                                                                                 | "Template updated"; its version becomes `v2`.                                                                                                                                                                                                                                                                                                         |
| T-12 | Open _Metrics v2_ → **Edit** in **two tabs**. In tab 1 change something and save. In tab 2 change something and save.                                        | Tab 2 is refused with "Someone else saved this template while you were editing. Reload to see their changes." and a **Reload** button. The message stays until you close it.                                                                                                                                                                          |
| T-13 | On _Metrics_ → **⋯** → **Launch**.                                                                                                                           | New Request opens with _Metrics_ already chosen (the rest is covered in Part 4). Leave the page.                                                                                                                                                                                                                                                      |

---

## Part 3 — Groups (2.3, 2.11), as Pat

| ID   | Steps                                                                                                                                                | Expected                                                                                                                                                                                                          |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G-01 | Click **Groups**.                                                                                                                                    | _Project Reporting_ with its five members.                                                                                                                                                                        |
| G-02 | **New group**. Leave the name blank, add nobody, click **Create group**.                                                                             | Refused, with no pop-up. At the top of the dialog, above Group name, a "Fix these before saving" box lists "Enter a group name" and "Add at least one officer"; "Enter a group name" also shows under Group name. |
| G-03 | Type the name `project reporting`. In the person search type `sarah` and pick Sarah Tan. Type `sarah` again. Then click **Create group**.            | The second search does not offer Sarah again (she is already in the list). Saving is refused: "A group with this name already exists. Choose a different name." under Group name, and the cursor moves there.     |
| G-04 | Rename it `QA Team`. In the person search type `Zed Example` (nobody matches) and choose to add them as a new person. Leave their email blank. Save. | Refused: "Enter a valid email for Zed Example". Type `zed@example.gov.sg` in that row's email box.                                                                                                                |
| G-05 | **Upload CSV or Excel** → `group-upload.csv`.                                                                                                        | Test Officer One and Test Officer Two are added. A box "Some rows were skipped" lists row 3 (not a valid email) and row 4 (already listed in row 2).                                                              |
| G-06 | **Create group**.                                                                                                                                    | `Group "QA Team" created`. Zed, Test Officer One and Two now exist as **people without accounts** (checked in S-01).                                                                                              |
| G-07 | _QA Team_ → **⋯** → **Edit**. Remove Test Officer Two, add Rahim, rename to `QA Team 2`. Save.                                                       | Saved; the members list shows the change.                                                                                                                                                                         |
| G-08 | Keep _QA Team 2_: it is deleted in X-03.                                                                                                             |                                                                                                                                                                                                                   |

---

## Part 4 — Launching requests (2.1, 2.2, 2.6, 2.7, 2.10), as Pat

### L-A: Use an existing template and pre-fill from an earlier request (2.10)

| ID   | Steps                                                                             | Expected                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L-01 | **Requests** → **New Request ▾**.                                                 | Three choices: Use existing template, Copy existing template, Start from blank.                                                                                                                                                                                                                                                                                                                                |
| L-02 | **Use existing template**, pick _Metrics_.                                        | The first card, **Request details**, holds the **Template** picker followed by the exercise name, description and deadline. Below it, a "What officers will see" preview: a read-only grid with the PMC column first. The exercise name defaults to `Metrics`.                                                                                                                                                 |
| L-03 | Rename it `Product Metrics Q4`. Set **Deadline (days from today)** to `7`.        | The date picker moves to 7 days from today, and the text reads "Closes at 11:59pm SGT on …" with the date written out (e.g. "16 November 2026"). Past dates cannot be picked.                                                                                                                                                                                                                                  |
| L-04 | Clear the exercise name, then click **Launch request** at the bottom of the page. | Nothing is checked while you type. On **Launch request** no confirmation opens: a red "Fix these before you launch" box at the top of the page lists "Enter an exercise name" (and that a group is needed), the same message shows under **Exercise name**, and the cursor is in that box. **Launch request** is never greyed out. Type `Product Metrics Q4` back in: the name message disappears as you type. |
| L-05 | Scroll down the page.                                                             | Everything is on one page, in this order: **Request details** (template first), the "What officers will see" preview, **Pre-fill method**, **Dataset preview** (empty for now), then **Recipients**, with **Launch request** at the bottom. There is no **Next** button.                                                                                                                                       |
| L-06 | Choose the group _Project Reporting_.                                             | All five members are listed and all five are ticked. The **Dataset preview** shows five **Blank** rows. A pre-fill never changes who is ticked: that is always up to you.                                                                                                                                                                                                                                      |
| L-07 | Under **Pre-fill method**, set **Pre-fill from** → _Product Metrics Q3_.          | The ticks do not change. The **Dataset preview** shows five rows (PMC, **Pre-filled**, Uptime %, Open tickets, Trend) with Q3's values. Type `bryan` in the table search: only Bryan's row remains. Clear the search.                                                                                                                                                                                          |
| L-08 | Untick Nicole, then click **Launch request**.                                     | No confirmation opens. A red "Fix these before you launch" box at the top of the page (it takes the focus) says pre-fill from Product Metrics Q3 needs the ticked recipients to be exactly its officers, and "Not a ticked recipient: Nicole Chua". The same messages show under **Pre-fill from**, and Nicole's row shows **Not ticked**. Tick Nicole again: the box disappears.                              |
| L-09 | **Launch request**.                                                               | A confirmation shows the request name, "5 selected" and the deadline with "11:59pm SGT". **Confirm & launch** → you land on the new request's page.                                                                                                                                                                                                                                                            |

### L-B: Copy an existing template, add columns, launch to four of five

| ID   | Steps                                                                                                                                                           | Expected                                                                                                                                                                                                                                                                                                                                      |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L-10 | **Requests** → **New Request ▾** → **Copy existing template**, pick _Metrics_.                                                                                  | The builder opens with a copy named `Metrics (copy)` and all of _Metrics_' columns. Nothing on the page names the original template.                                                                                                                                                                                                          |
| L-11 | Name the template `Metrics + Risk`. Add `Risk level` (Dropdown, values `Low, Medium, High`) and `Notes` (Text, not required).                                   | The preview shows both new columns. The field type list offers only Text, Number, Currency, Date and Dropdown. The exercise name follows the template name (until you edit it yourself).                                                                                                                                                      |
| L-12 | Choose _Project Reporting_ (everyone is ticked). Leave **Pre-fill from** on **Blank worksheets**. Untick **Nicole**. **Launch request** → **Confirm & launch**. | The request launches with 4 worksheets. **Templates** now lists _Metrics + Risk_ (saved together with the request); _Metrics_ is unchanged.                                                                                                                                                                                                   |
| L-13 | Start another **Copy existing template** of _Metrics_. Change the template name to `metrics` (already taken; case does not matter). Click **Launch request**.   | No confirmation opens. The red "Fix these before you launch" box at the top lists "A template with this name already exists. Choose a different name.", the same message shows under the **Template name** box, and the cursor is in it. Change the name back to `Metrics (copy)`: that message disappears. Leave the page without launching. |

### L-C: Start from blank with Import columns from Excel (2.6, 2.7)

| ID   | Steps                                                                                                                                  | Expected                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L-14 | **New Request ▾** → **Start from blank** → **Import columns from Excel** (in **Request details**) → `template-import.csv`.             | The dialog says its 5 data rows will pre-fill the request. `Status` is already suggested as a **Dropdown** with values `On track, At risk`. Change nothing and click **Use these columns**.                                                                                                                                                                                                                                        |
| L-15 | Look at the page.                                                                                                                      | A message says "Imported 3 columns and 5 rows". In **Request details**, the **Template name** is `template-import`; rename it `Project Health Check`. The **Columns** and **Preview** cards follow.                                                                                                                                                                                                                                |
| L-16 | Scroll down, then choose _Project Reporting_.                                                                                          | Before a group is chosen, **Pre-fill from** already shows **Data from an Excel file**, with the line "template-import.csv: 5 rows, imported with the columns", and the **Dataset preview** lists the file's five rows as **From pre-fill**. After choosing the group, all five members are ticked and the rows show **Pre-filled** with each officer's Budget, Status and Go-live date. **Launch request** → **Confirm & launch**. |
| L-17 | Repeat L-14, but in the import dialog delete `At risk` from the `Status` values, leaving only `On track`. Click **Use these columns**. | The dialog stays open. A red "Fix these before you continue" box at the top of the dialog (it takes the focus) says the rows with "At risk" (Rahim Osman, Bryan Koh) have a Status that must be one of: On track. **Cancel import** and leave the page.                                                                                                                                                                            |

### L-D: Pre-fill from Excel with a saved template (2.7)

Pre-fill is chosen in one place, the **Pre-fill method** card between **Request details** and **Recipients**. It changes the starting values, never who is ticked.

| ID   | Steps                                                                                                                                                                                                                                              | Expected                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L-18 | **New Request ▾** → **Use existing template** → _Metrics_. Name it. Under **Pre-fill method**, **Pre-fill from** → **Data from an Excel file**. Choose _Project Reporting_. Click **Launch request**; then **Upload Excel** → `prefill-valid.csv`. | **Launch request** without a file: the red box lists "Upload the Excel file to pre-fill from, or choose blank worksheets", also shown under **Pre-fill from**. After the upload: "Read 5 rows from prefill-valid.csv", no warnings, the box disappears, the card shows "prefill-valid.csv: 5 rows", the button now reads **Replace file**, and the **Dataset preview** shows five **Pre-filled** rows (e.g. Bryan Koh: 96.5, 35, Down). |
| L-19 | On the same page, **Replace file** → `prefill-bad.csv`.                                                                                                                                                                                            | A box next to the button, "prefill-bad.csv cannot be used. Fix these and upload it again.", lists three problems: "Sarah Tan: Uptime % must be a number", "Row 2 has no PMC", and `"Sarah Tan" is on more than one row. Each officer takes one row`. The table still shows prefill-valid.csv's values.                                                                                                                                  |
| L-20 | **Replace file** → `prefill-partial.csv`.                                                                                                                                                                                                          | "Read 2 rows from prefill-partial.csv", plus a warning: "Columns not in this template were skipped: Colour. No column for: Trend."                                                                                                                                                                                                                                                                                                      |
| L-21 | Click **Launch request**. Then set **Pre-fill from** → **Blank worksheets**, and back to **Data from an Excel file**.                                                                                                                              | With the file: the ticks did not change, the red box says "Not in prefill-partial.csv:" followed by Rahim Osman, Bryan Koh and Nicole Chua, and those three rows show **Not in pre-fill**. With **Blank worksheets** the box disappears and every row is **Blank**; back on the file, it is still loaded (no new upload) and the box returns.                                                                                           |
| L-22 | In **Recipients**, **+ New group**: name it `Pre-fill check`, add Sarah Tan, Aisha Rahman and Rahim Osman (search by name), **Create group**.                                                                                                      | _Pre-fill check_ is chosen with all three ticked. The box says "Not in prefill-partial.csv: Rahim Osman". **Edit group** can now be used.                                                                                                                                                                                                                                                                                               |
| L-23 | **Edit group**.                                                                                                                                                                                                                                    | The same dialog as on the Groups page opens with the group's name and three members, and says changes are saved to the group and apply to every later request. Remove Rahim Osman and **Save changes**: `Group "Pre-fill check" updated`. Sarah and Aisha are still ticked, the box disappears and both rows show **Pre-filled**.                                                                                                       |
| L-24 | **Edit group** again, add Bryan Koh, save. Then press the browser's reload button.                                                                                                                                                                 | Bryan is ticked for you (new members are ticked), so the box comes back with "Not in prefill-partial.csv: Bryan Koh". On reload the browser asks you to confirm leaving the page (in-app links do not ask). Leave: no request was saved. _Pre-fill check_ stays on the Groups page; delete it there if you like.                                                                                                                        |

---

## Part 5 — Request page and tracking (2.4, 2.5, 2.1 add officers), as Pat

| ID   | Steps                                                                                                | Expected                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R-01 | **Requests**.                                                                                        | Product Metrics Q3 (**Completed**, 5/5 approved), and Product Metrics Q4, Metrics + Risk, Project Health Check, Q4 Readiness Check (all **In progress**, 0 approved, "0 submitted").                                                                                                                                                                                                                                                       |
| R-02 | Filter Status = Completed; then Deadline = Due this week; then sort by Request name; then **Reset**. | Each filter narrows the list as named; Reset shows everything again.                                                                                                                                                                                                                                                                                                                                                                       |
| R-03 | **⋯** on Product Metrics Q3.                                                                         | View, **Download** (only offered on Completed requests) and Delete. Press Esc.                                                                                                                                                                                                                                                                                                                                                             |
| R-04 | Open _Product Metrics Q4_.                                                                           | Header: the name and an In progress badge, with **Add officers** and **Delete** on the right (Download is only in the Master Worksheet tab). Below it, three labelled boxes: **Deadline** ("Due …"), **Template** `Metrics (v1)` and **Group** `Project Reporting`. Stat cards: Recipients 5, Not submitted / returned 5, Awaiting approval 0, Approved 0. Tabs: Master Worksheet ("No approved worksheets yet.") and Submission Tracking. |
| R-05 | **Submission Tracking** tab.                                                                         | 5 rows: Officer and department, Project "—", Approving Officer "—", Draft, Last submitted "—". Try the status filter, and search `aisha`.                                                                                                                                                                                                                                                                                                  |
| R-06 | Click Bryan's row.                                                                                   | A read-only worksheet titled with the request name (Bryan has not set a project yet). Below the title, labelled boxes: **Officer** Bryan Koh, **Deadline**, **Approving Officer** "—" and **Last submitted** "—". Then the pre-filled values, and a remarks panel with no box to write in.                                                                                                                                                 |
| R-07 | Go to **Requests** → _Metrics + Risk_ → **Add officers**.                                            | Only Nicole can be ticked; the four already in the request are shown as unavailable. Tick Nicole and add her.                                                                                                                                                                                                                                                                                                                              |
| R-08 | Look at the page.                                                                                    | Recipients is now 5; Nicole's worksheet is Draft and blank.                                                                                                                                                                                                                                                                                                                                                                                |

---

## Part 6 — Officer worksheets (Epic 3, 6.1)

### Sarah: the happy path. Sign in as **Sarah**.

| ID   | Steps                                                                                                                                                                      | Expected                                                                                                                                                                                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W-01 | **Worksheets**.                                                                                                                                                            | Rows for Product Metrics Q4, Metrics + Risk, Project Health Check and Q4 Readiness Check (open), plus Product Metrics Q3 (closed). Stat cards: All, Needs attention, Drafts, Awaiting review. Project shows "Not set yet" on the new ones.                                       |
| W-02 | Try the status filter (Returned, Draft…), the Deadline filter (Due this week, Overdue) and each Sort (Earliest deadline, Latest deadline, Oldest submitted, Request name). | Each filters or sorts as named.                                                                                                                                                                                                                                                  |
| W-03 | Open _Product Metrics Q4_.                                                                                                                                                 | The PMC column shows "Sarah Tan" and cannot be edited. Values are pre-filled from Q3 (99.9, 12, Up). Status Draft.                                                                                                                                                               |
| W-04 | Change Open tickets to `10` and wait about 2 seconds. Then reload the page.                                                                                                | The status next to the grid goes "Unsaved changes" → "Saving…" → **Autosaved**. After reloading, the value is still 10.                                                                                                                                                          |
| W-05 | Click Uptime %, type `1.` and press Tab.                                                                                                                                   | The cursor moves to the next cell. The value is saved when you leave the cell, not while you type. Set Uptime % back to `99.9`.                                                                                                                                                  |
| W-06 | In Excel or Numbers, type `99.8`, `11`, `Flat` in three cells side by side, copy them, click Uptime % in the app and paste (Cmd+V).                                        | All three cells fill, from the clicked cell to the right.                                                                                                                                                                                                                        |
| W-07 | Leave Project and Approving Officer empty. **Submit to AO**.                                                                                                               | Refused: a box at the top of the page titled "Enter your project and choose your Approving Officer before you submit." lists both problems. "Enter your project." also shows under Project (which gets the cursor) and "Choose your Approving Officer." under Approving Officer. |
| W-08 | Type the project `HR Portal 2`. In Approving Officer, search `sarah`.                                                                                                      | Sarah herself is not offered. Search `chen` and pick Director Chen.                                                                                                                                                                                                              |
| W-09 | **Submit to AO**.                                                                                                                                                          | "Submitted to your Approving Officer". Status **Awaiting review**, the grid is read-only and the Approving Officer can no longer be changed.                                                                                                                                     |

### Aisha: validation, remarks. Sign in as **Aisha**.

| ID   | Steps                                                                                                                               | Expected                                                                                                                                                                                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W-10 | Open _Product Metrics Q4_. Clear the `Trend` cell. Set project `HR Portal 3` and Approving Officer Director Chen. **Submit to AO**. | Refused: a box at the top of the page titled "One cell needs fixing before you can submit. It is highlighted in the worksheet." lists "Trend is required". The Trend cell is highlighted, and hovering the cell shows the same. |
| W-11 | Type `abc` in Uptime %. **Submit to AO**.                                                                                           | Now two cells are listed, including "Uptime % must be a number". Click that line in the list: the cursor jumps to the cell. Fix both cells (e.g. `99.2` and `Up`) but **do not submit yet**.                                    |
| W-12 | In the remarks panel, write `Uptime dipped in August due to migration.` and send it.                                                | The remark shows with your name and time, with edit (pencil) and delete (bin) buttons. Edit it once (change any word) and save.                                                                                                 |
| W-13 | Write a second remark but do not send it. Reload the page.                                                                          | The unsent text is still in the box (the panel notes "Unsent drafts are saved on this browser."). Clear it.                                                                                                                     |
| W-14 | **Submit to AO**.                                                                                                                   | "Submitted to your Approving Officer". Status Awaiting review; your remark can no longer be edited or deleted.                                                                                                                  |

### Rahim and Bryan: other paths

| ID   | Steps                                                                                                                                                                    | Expected                                                                                                                                                                                                                                                                            |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W-15 | Sign in as **Rahim**. Open _Metrics + Risk_ (blank). Set project `Payroll Modernisation`, Approving Officer **Deputy Director Faisal**. **Submit to AO** with no values. | Refused: "The worksheet is empty. Fill it in before you submit." at the top of the page.                                                                                                                                                                                            |
| W-16 | **Import Excel** → `worksheet-import.csv`.                                                                                                                               | The worksheet fills from the file's second data row: 99.5, 4, Up, Medium. "Worksheet filled from worksheet-import.csv" notes "No column for: Notes", and "Some of the file was not imported" lists the first data row's invalid value and that a worksheet holds one set of values. |
| W-17 | **Import Excel** again and pick `~/Desktop/too-big.csv` (made in 0.5).                                                                                                   | Refused at once, before anything uploads: "The file is too large. Upload a file under 10 MB." (The file picker only lets you choose .xlsx and .csv files, so a wrong type cannot normally be picked.)                                                                               |
| W-18 | **Submit to AO**.                                                                                                                                                        | "Submitted to your Approving Officer". Status Awaiting review.                                                                                                                                                                                                                      |
| W-19 | Sign in as **Bryan**. Open _Product Metrics Q4_ in **two tabs**. In tab 1 change Open tickets and wait for **Autosaved**. Then in tab 2 change any cell.                 | Tab 2 shows "This worksheet changed in another tab or window. Reload to continue." with a **Reload** button, and it stays until closed. Close tab 2. Leave Bryan's worksheet as a Draft (it is used in Part 9).                                                                     |

---

## Part 7 — Review and approval (Epic 4)

| ID   | Steps                                                                                               | Expected                                                                                                                                                                               |
| ---- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V-01 | Sign in as **Director Chen**.                                                                       | You land on **Reviews**; the Reviews item in the header has a badge of 2.                                                                                                              |
| V-02 | Look at the Reviews list.                                                                           | Sarah's and Aisha's Q4 worksheets (**Awaiting review**), plus his four approved Q3 ones. Status filter Awaiting review leaves the two; the Request filter narrows the list by request. |
| V-03 | Open Aisha's.                                                                                       | A read-only grid ("Read-only. To correct anything, return it to the officer with a remark."). Her edited remark from W-12 is visible.                                                  |
| V-04 | Click **Return to officer**, leave the remark empty, and click **Return to officer** in the dialog. | The dialog stays open. "Add a remark that explains what needs to change." shows under the remark box, which gets the cursor. Type a remark: the message disappears.                    |
| V-05 | Type the remark `Explain the ticket count.` and click **Return to officer**.                        | Aisha's worksheet now shows Returned.                                                                                                                                                  |
| V-06 | Open Sarah's Q4 worksheet → **Approve submission**.                                                 | A confirmation "Approve this submission?" with no remark box (remarks go in the panel). **Approve** → "Submission approved".                                                           |
| V-07 | Sign in as **Aisha**. **Worksheets**.                                                               | Q4 shows **Returned** with a **New remark** badge; the Worksheets item in the header has a badge.                                                                                      |
| V-08 | Open it.                                                                                            | A "Changes requested" box quotes Director Chen's remark; the New remark badge clears. The grid can be edited again; the Approving Officer is fixed to Director Chen.                   |
| V-09 | Change Open tickets, add a remark replying to him, then **Resubmit to AO**.                         | "Resubmitted to your Approving Officer".                                                                                                                                               |
| V-10 | Sign in as **Director Chen**. Open Aisha's worksheet.                                               | Awaiting review with a **Resubmitted** tag, and every remark in order. **Approve submission** → **Approve**.                                                                           |
| V-11 | Sign in as **Deputy Director Faisal**. **Reviews**.                                                 | Rahim's _Metrics + Risk_ worksheet (Awaiting review), plus Nicole's Q3 worksheet (Auto-approved, from the seed). Open Rahim's and approve it.                                          |

---

## Part 8 — Master Worksheet and download (2.8, 2.9), as Pat

| ID   | Steps                                                               | Expected                                                                                                                                                         |
| ---- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M-01 | Sign in as **Pat**. **Requests**, find _Product Metrics Q4_.        | 2 of 5 approved, "2 submitted".                                                                                                                                  |
| M-02 | Open it → **Master Worksheet** tab.                                 | Two rows (Sarah, Aisha) with columns `#`, PMC, Project, Uptime %, Open tickets, Trend: only approved worksheets appear. Search `Portal 3`: only Aisha's remains. |
| M-03 | **Download**.                                                       | A file `Product_Metrics_Q4_<yyyymmdd>.xlsx` downloads. In Excel: columns PMC, Project, then the fields in template order; one row per approved worksheet.        |
| M-04 | Open _Metrics + Risk_ → **Master Worksheet** → **Download**.        | One row, Rahim's, with his Risk level; Notes is blank.                                                                                                           |
| M-05 | _Product Metrics Q4_ → **Submission Tracking** → click Sarah's row. | The page is titled with her project "HR Portal 2", and shows her Approving Officer, Last submitted and the **Approved** time.                                    |

---

## Part 9 — Deadline automation (Epic 5)

The launch form cannot set a past deadline, so you move two deadlines into the past with SQL. In
local development the app closes overdue requests by itself about once a minute.

1. In Bryan's window, sign in as **Bryan** and open _Product Metrics Q4_ (still a Draft).
2. In a **second terminal** (leave the app running in the first), run:

```bash
docker compose exec db psql -U xsemble -d xsemble -c \
  "update collation_requests set deadline_at = now() - interval '1 minute' where name in ('Product Metrics Q4','Metrics + Risk');"
```

It prints `UPDATE 2`.

| ID   | Steps                                                                                                                                             | Expected                                                                                                                                                                             |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D-01 | Straight away, in Bryan's window, reload the page and try to edit a cell.                                                                         | **Deadline** reads "Closed …" in red, and the cells cannot be edited. Locking happens at the deadline itself; it does not wait for the automatic run.                                |
| D-02 | In the second terminal run `npm run jobs:deadlines` (or wait a minute). Then sign in as **Pat** → _Product Metrics Q4_ → **Submission Tracking**. | Sarah and Aisha: **Approved**. Rahim, Bryan and Nicole (pre-filled but never submitted): **Auto-approved** with the values they had, project blank. The request shows **Completed**. |
| D-03 | **Master Worksheet** tab.                                                                                                                         | Five rows; the auto-approved ones have an **Auto** badge and an empty Project.                                                                                                       |
| D-04 | _Metrics + Risk_ → **Submission Tracking**.                                                                                                       | Rahim: Approved. Sarah, Aisha, Bryan, Nicole (blank drafts): **Not submitted**, and they are not in its Master Worksheet. The request shows **Overdue**.                             |
| D-05 | Sign in as **Director Chen** or **Faisal** and open any worksheet in these two requests.                                                          | No Approve or Return buttons, and remarks are closed.                                                                                                                                |
| D-06 | Sign in as **Pat** → **Audit**, filter by Submission.                                                                                             | "Auto-approved … at the deadline" and "Marked not submitted …" events, with **System** as the actor.                                                                                 |

---

## Part 10 — Deleting (1.7, 2.11, 2.12), as Pat

| ID   | Steps                                                                                                 | Expected                                                                                                                                                                                                                              |
| ---- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X-01 | **Requests** → **⋯** on _Project Health Check_ → **Delete**.                                          | The confirmation says it permanently deletes the request and its 5 worksheets, with their remarks, that officers and Approving Officers lose access, and "This cannot be undone." Confirm.                                            |
| X-02 | Look at Requests; sign in as Sarah and look at Worksheets; sign back in as Pat and look at Templates. | The request is gone from Requests and from Sarah's Worksheets. **Templates** still lists _Project Health Check_.                                                                                                                      |
| X-03 | **Groups** → **⋯** on _QA Team 2_ → **Delete**.                                                       | The confirmation says requests already launched from this group keep their worksheets, but you can no longer add officers to them from it. Confirm: the group is gone.                                                                |
| X-04 | Open _Metrics + Risk_ and click its **Delete** button.                                                | The confirmation counts 5 worksheets "including 1 approved worksheet and their data in the Master Worksheet". Confirm: you land on Requests and it is gone.                                                                           |
| X-05 | **Templates** → **⋯** on _Risk Register_ → **Delete**.                                                | The confirmation says it permanently removes the template from the library and "This cannot be undone." (no requests used it, so none are mentioned). Confirm: a message says the template was deleted, and it is gone from the list. |
| X-06 | Open _Metrics v2_ (**⋯** → **Edit**) and click its **Delete** button.                                 | The same confirmation. Confirm: you land on **Templates** and _Metrics v2_ is gone. _Metrics_ and every request launched with it are unchanged.                                                                                       |

---

## Part 11 — Audit history (7.4)

| ID   | Steps                                      | Expected                                                                                                                                                                                                                                                                                      |
| ---- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U-01 | As Pat, **Audit**.                         | A paged list, newest first: template created / updated, group created / updated / deleted, request launched (with the pre-fill source), officers added, submitted, returned, resubmitted, approved, auto-approved, not submitted, request deleted, template deleted. Each shows who and when. |
| U-02 | Filter by type; then search `Aisha`.       | The filter and search work, and the address bar keeps `?type=`. Pat has no **Account** filter.                                                                                                                                                                                                |
| U-03 | Sign in as the **super admin**. **Audit**. | Also shows **Account** events: sign-ins, sign-outs, failed sign-ins (from B-02), password set, reset links, PMO changes.                                                                                                                                                                      |

---

## Part 12 — Accounts and passwords (7.2, 7.3), as the super admin

| ID   | Steps                                                                                                                                                                             | Expected                                                                                                                                                                                                                                                                        |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S-01 | **Accounts**.                                                                                                                                                                     | Everyone in the people directory: the seeded users **Active**, and Zed, Test Officer One and Two (from G-04, G-05) with no account.                                                                                                                                             |
| S-02 | **⋯** on Test Officer One → **Activate account**.                                                                                                                                 | A dialog filled in with their name and email. Tick **PMO**, then confirm. A **one-time setup link** is shown once, valid for 72 hours, with a copy button. Copy it. Their status becomes **Setup pending**.                                                                     |
| S-03 | In your other browser window, sign out if needed and open the copied link. Enter an 11-character password twice.                                                                  | Refused: the password needs at least 12 characters. Enter a valid password (12+ characters) twice and submit.                                                                                                                                                                   |
| S-04 | Look at the page.                                                                                                                                                                 | You are on the sign-in page with "Your password is set. Sign in to continue." Sign in as `test.one@example.gov.sg`: you land on Requests (PMO). They can now be chosen as an Approving Officer.                                                                                 |
| S-05 | Open the same setup link again.                                                                                                                                                   | "This link has expired or has already been used. Ask your administrator for a new one."                                                                                                                                                                                         |
| S-06 | Back as the super admin: **New account** with a new name and email, PMO not ticked.                                                                                               | A new person, a Setup pending account and a setup link.                                                                                                                                                                                                                         |
| S-07 | Turn **PMO** on for Sarah, then off again.                                                                                                                                        | "PMO granted", then "PMO removed". While it is on, Sarah sees the PMO pages after reloading.                                                                                                                                                                                    |
| S-08 | **⋯** on Bryan → **Disable account** → confirm.                                                                                                                                   | Status Disabled. Signing in as Bryan now fails with the usual "The email or password is not correct…". **⋯** → **Enable account** restores him.                                                                                                                                 |
| S-09 | **⋯** on an active user (e.g. Rahim) → **Reset link**.                                                                                                                            | A one-time reset link. Opening it lets you set a new password; Rahim's other sessions are signed out.                                                                                                                                                                           |
| S-10 | Look at the super admin's own row.                                                                                                                                                | It cannot be disabled and cannot be given PMO (no such options).                                                                                                                                                                                                                |
| S-11 | In the second terminal: `npm run admin:reset-password`.                                                                                                                           | Prints a one-time reset link for the super admin (7.3).                                                                                                                                                                                                                         |
| S-12 | Sign in as **Sarah** in both windows. In one, user menu → **Change password**. Try: a wrong current password; then a new password equal to the current one; then a valid new one. | First: "This is not your current password. Check it and try again." under Current password, with the cursor there. Second: "Your new password needs to be different from your current one." Third: it succeeds, and Sarah is signed out in the other window (reload it to see). |

---

## Part 13 — Security and access checks

| ID   | Steps                                                                                                                                                                              | Expected                                                                                                                                                    |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S-20 | As **Pat**, open _Product Metrics Q4_ → Tracking → Sarah's row, and note the worksheet id at the end of the address. As **Aisha**, open `localhost:3000/worksheets/<that id>`.     | "Page not found": officers only see their own worksheets.                                                                                                   |
| S-21 | As **Sarah**, open `localhost:3000/reviews/<the same id>`.                                                                                                                         | "Page not found": she is not its Approving Officer.                                                                                                         |
| S-22 | Copy _Product Metrics Q4_'s address part after `/requests/` (its ref). Signed out, open `localhost:3000/api/requests/<ref>/export`. Then sign in as Sarah and open it again.       | Signed out: a 401 response whose body includes `"code":"unauthenticated"`. As Sarah (not PMO): 403 with `"code":"forbidden"`.                               |
| S-24 | In the second terminal: `curl -s localhost:3000/api/health` and `curl -s localhost:3000/api/health/ready`. Then `npm run db:down` and run both again. Finish with `npm run db:up`. | Both print `{"status":"ok"}`. With the database stopped, `/api/health` still prints ok and `/api/health/ready` returns `"code":"unavailable"` (status 503). |

S-23 (account lockout) is at the end of Part 13b, because it locks an account.

---

## Part 13b — Errors and recovery (7.5)

Earlier parts closed or deleted most of Sarah's open worksheets, so first launch a fresh one for these checks.

| ID   | Steps                                                                                                                                                                                        | Expected                                                                                                                                                                                                                                                                                                                           |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E-00 | As **Pat**: **New Request ▾** → **Use existing template** → _Metrics_. Name `Error checks`, deadline 7 days. _Project Reporting_ (everyone is ticked), Blank worksheets, launch and confirm. | The request launches with 5 worksheets.                                                                                                                                                                                                                                                                                            |
| E-01 | As Pat, **Templates** → **New template**. Name it `Error test`, leave column A unnamed, make column B a Dropdown with no values. **Save template**.                                          | No pop-up. A "Fix these before saving" box above Template name lists both problems; each also shows under its input, and the cursor is on the first. Clicking a line in the box moves the cursor to that input. Leave without saving.                                                                                              |
| E-02 | As **Sarah**, open _Error checks_. Leave Project empty, choose Director Chen as Approving Officer, **Submit to AO**.                                                                         | A box at the top of the page titled "Enter your project and choose your Approving Officer before you submit.", and "Enter your project." under Project, which gets the cursor.                                                                                                                                                     |
| E-03 | Set Project `Test`. Type `abc` in Uptime %, `5` in Open tickets, choose `Up` for Trend. **Submit to AO**.                                                                                    | "One cell needs fixing before you can submit…" with "Uptime % must be a number" listed as a link; clicking it moves the cursor to that cell. (With a screen reader on, the cell reads out the same message.)                                                                                                                       |
| E-04 | As **Pat**, **Groups** → **New group**, name `Project Reporting`, add any one person, **Create group**.                                                                                      | "A group with this name already exists. Choose a different name." under Group name, with the cursor there. No pop-up. Cancel.                                                                                                                                                                                                      |
| E-05 | As **Sarah**, open _Error checks_. Open the browser's developer tools (Cmd+Option+I) → **Network** tab → set throttling to **Offline**. Change a cell and wait.                              | A message "xSemble could not be reached. Check your connection, then try again." stays on screen until you close it, and the save status shows **Not saved**. Set throttling back to **No throttling** and change a cell again: it shows **Autosaved**.                                                                            |
| E-06 | Open `localhost:3000/requests/req_doesnotexist`.                                                                                                                                             | "Page not found" under the app header, with **Go to my home page**.                                                                                                                                                                                                                                                                |
| E-07 | As **Sarah** (not PMO), open `localhost:3000/groups`.                                                                                                                                        | "You do not have access to this page" under the app header.                                                                                                                                                                                                                                                                        |
| E-08 | In the second terminal, `npm run db:down`. Load any app page.                                                                                                                                | "Something went wrong" with a reference and a **Try again** button. (In development Next.js may first show its own red error panel; close it with Esc to see the app's page.) The first terminal's log has an error entry carrying the same reference (`"digest"`). Run `npm run db:up`, then click **Try again**: the page loads. |

### S-23: account lockout (do this last)

| ID   | Steps                                                                                                       | Expected                                                                                                                                                                                                                                                                                                                                                 |
| ---- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S-23 | Signed out, sign in as **Deputy Director Faisal** with a wrong password 5 times, then with the correct one. | Every attempt, including the correct one, says "The email or password is not correct. Check them and try again.": the reply never reveals the lock. As the super admin, **Audit** shows "Deputy Director Faisal locked after 5 failed sign-in attempts". The lock lasts 15 minutes; to undo it at once, run `npm run dev:seeded` (this resets all data). |

---

## Part 14 — Automated checks

```bash
npm run check    # typecheck + lint + format:check + vitest (incl. a full workflow test on PGlite,
                 # and copy checks for every error message and UI string)
npm test         # tests only
```

---

## Coverage by story

| Story                                | Tests                               |
| ------------------------------------ | ----------------------------------- |
| 1.1 Choose how to create             | L-01, L-02, L-10, L-14, T-02        |
| 1.2 Create from blank                | T-02 – T-08                         |
| 1.3 Field types, PMC column          | T-04, T-05, L-11                    |
| 1.4 / 1.6 Copy / duplicate           | T-10, L-10 – L-12                   |
| 1.5 Edit (versioning, frozen copy)   | T-11, T-12, R-04                    |
| 1.7 Delete a template                | X-05, X-06                          |
| 2.1 Launch, deadline, add officers   | L-01 – L-13, R-07, R-08             |
| 2.2 Preview before launch            | L-02, L-07, L-08, L-09              |
| 2.3 / 2.11 Groups                    | G-01 – G-08, L-22 – L-24, X-03      |
| 2.4 / 2.5 Cover page, tracking       | R-01 – R-06, M-05                   |
| 2.6 Fields from Excel headers        | T-09, L-14, L-17                    |
| 2.7 Pre-fill from Excel              | L-14 – L-24                         |
| 2.8 / 2.9 Master Worksheet, download | M-01 – M-04, D-03                   |
| 2.10 Pre-fill from earlier request   | L-07, L-08                          |
| 2.12 Delete a request                | X-01, X-02, X-04                    |
| 3.1 Officer inbox                    | W-01, W-02, V-07                    |
| 3.2 Complete a worksheet             | W-03 – W-06, W-19                   |
| 3.3 / 3.5 Remarks                    | W-12 – W-14, V-03, V-07 – V-10      |
| 3.4 / 3.6 Submit, resubmit           | W-07 – W-11, W-15, V-09             |
| 4.1 – 4.4 Review, return, approve    | V-01 – V-11                         |
| 5.1 Deadline automation              | D-01 – D-06                         |
| 6.1 Officer Excel import             | W-16, W-17                          |
| 7.1 Sign-in, sessions                | B-01 – B-10, S-08, S-12, S-23       |
| 7.2 / 7.3 Accounts, recovery         | S-01 – S-12                         |
| 7.4 Audit                            | U-01 – U-03, D-06                   |
| 7.5 Errors and recovery              | E-01 – E-08, T-12, W-17, W-19, S-24 |

## Known gaps to keep in mind

- **Without an Excel dropdown, Dropdown detection needs repetition.** A column with an Excel
  dropdown (data validation list) is always suggested as a Dropdown with its choices. Otherwise it
  needs at least 4 filled cells, each distinct value appearing about twice on average, so a short
  column of mostly different values is suggested as Text; changing it to Dropdown fills in its
  values. A CSV has no dropdowns, and `template-import.csv` is built to pass.
- **Currency is Singapore dollars only.** A Currency or Accounting format in any currency is
  suggested as Currency, and shown as `$`.
- **On Kubernetes, statuses change on the CronJob's next run** (every five minutes). Worksheets
  lock at 11:59pm SGT regardless.
- **A header flagged "unsupported"** in the Excel import (e.g. `#N/A`) is excluded by default, but
  can be ticked back in without renaming it.
