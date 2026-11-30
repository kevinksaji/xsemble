# Test flows for the latest changes

Manual checks for the last three commits:

| Commit    | What changed                                                                                                             | Flows  |
| --------- | ------------------------------------------------------------------------------------------------------------------------ | ------ |
| `279f81f` | Officer names and column headers match even with look-alike characters; the "deadline has passed" box is gone            | F, H   |
| `69f7028` | Currency field type; Excel dropdowns and Currency formats read on import; template delete; launch on one page; Node 26   | A–E, G |
| `ed3c168` | Pre-fill decoupled from groups; SGDS validation; labelled facts; plain Approve confirmation; template "based on" removed | I      |

Do the flows **in order**: each one uses what the one before it created. Budget about an hour.
Rows use the same layout as [`TEST-PLAN.md`](TEST-PLAN.md): **bold** is something to click, and
text in quotes is what the screen should say.

## Setup

1. `nvm use` and check `node -v` prints `v26…` (the project now needs Node 26).
2. `.env` has `SEED_PASSWORD=demo-password-2026`.
3. Run `npm run dev:seeded`. It wipes the local database, applies every migration, seeds the demo
   data and starts the app on http://localhost:3000.
4. All accounts use the password `demo-password-2026`: Pat (`pat.pmo@example.gov.sg`, PMO), Sarah
   (`sarah.tan@…`), Aisha (`aisha.rahman@…`), Director Chen (`director.chen@…`). All emails end
   in `@example.gov.sg`.

The test files are in [`docs/sample-data/`](sample-data/). The new ones for these flows:

| File                          | What it holds                                                                                                                                                                                          | Used in |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| `budget-import.xlsx`          | Five officers. `Budget` cells use Excel's Currency format, `Spend to date` the Accounting format, `Savings` is money typed as text. `Status`, `Region` and `Priority` have Excel dropdowns (see A-02). | A, B    |
| `headers-only-import.xlsx`    | Headers only, no rows. `Budget` is formatted as Currency; `Status` has a dropdown (Not started, In progress, Done).                                                                                    | C       |
| `worksheet-budget-import.csv` | One officer's worksheet: a bad row (`lots` as the Budget), then a good one written as `S$4,750,000.5`, `$1,300,000` and `(250)`.                                                                       | D       |
| `prefill-budget-bad.csv`      | Three bad rows: `about $5m`, a Status of `Cancelled`, and `US$100` (only Singapore dollars are read).                                                                                                  | E       |
| `prefill-budget.csv`          | Money written every way the app accepts: `S$5,000,000`, `SGD 6200000`, `(2,500.00)`, `-$35000`, `$-5`, `$ -`, `$0.004`, `$28400000.999`, and dropdown values in lower case.                            | E       |
| `prefill-lookalike.xlsx`      | The five _Project Reporting_ officers for the _Metrics_ template, with characters you cannot see, as text copied from Outlook or Word arrives (see F-01).                                              | F       |

---

## A. Start from blank: Currency and Excel dropdowns detected (2.6, 1.3)

Sign in as **Pat**.

| ID   | Steps                                                                                                                                                    | Expected                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A-01 | **Requests** → **New Request ▾** → **Start from blank** → **Import columns from Excel** (in the first card, **Request details**) → `budget-import.xlsx`. | The dialog says "The 5 data rows will pre-fill the request", and its description says Currency/Accounting columns become Currency and columns with an Excel dropdown become Dropdown. PMC is not offered as a field.                                                                                                                                                                                                                                                                                   |
| A-02 | Read the suggested types.                                                                                                                                | In file order: **Budget** Currency (Excel Currency format), **Spend to date** Currency (Accounting format), **Savings** Currency (text such as `$1,200`), **Headcount** Number, **Status** Dropdown `On track, At risk, Delayed`, **Region** Dropdown `North, South, East, West, Central`, **Priority** Dropdown `High, Medium, Low`, **Notes** Text. `Delayed` is used by no row: it can only come from the Excel dropdown. Region's choices come from a hidden sheet, Priority's from a named range. |
| A-03 | Change **Notes** to Dropdown.                                                                                                                            | Its options fill in with the column's own five values (Vendor onboarded, Awaiting sign-off, …) for you to edit. Change it back to **Text**.                                                                                                                                                                                                                                                                                                                                                            |
| A-04 | Change **Headcount** to Currency, then back to Number. Change nothing else; **Use these columns**.                                                       | The dialog closes. "Imported 8 columns and 5 rows". In **Request details** the **Template name** is `budget-import`: rename it `Project Budget`. The exercise name follows it.                                                                                                                                                                                                                                                                                                                         |
| A-05 | Look at the template's columns and the **Preview**.                                                                                                      | The field type list offers Text, Number, Currency, Date and Dropdown. Under each preview column its type is shown, and Budget, Spend to date and Savings say **Currency**.                                                                                                                                                                                                                                                                                                                             |

## B. One-page launch with the imported rows (2.1, 2.2, 2.7)

| ID   | Steps                                                    | Expected                                                                                                                                                                                                                                                                                                                                                                           |
| ---- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B-01 | Scroll down the page.                                    | One page, in this order: **Request details** (Template name first, then exercise name, description, deadline), **Columns**, **Preview**, **Pre-fill method**, **Dataset preview**, **Recipients**, then **Launch request**. No **Next** button. **Pre-fill from** already shows **Data from an Excel file** with the line "budget-import.xlsx: 5 rows, imported with the columns". |
| B-02 | Look at the **Dataset preview** before choosing a group. | Five rows marked **From pre-fill**. Amounts show as dollars, right-aligned: Sarah's Budget `$4,500,000.00`; Rahim's Spend to date `-$35,000.00`; Bryan's Savings `-$150.00` (from `(150.00)`); Nicole's Savings `$0.00` (from the accounting zero `$ -`).                                                                                                                          |
| B-03 | Click **Launch request** with no group chosen.           | No confirmation. A red "Fix these before you launch" box at the top lists that a group is needed, with the same message under the group picker. **Launch request** is never greyed out.                                                                                                                                                                                            |
| B-04 | Choose _Project Reporting_.                              | All five are ticked; the rows turn **Pre-filled**. The red box clears.                                                                                                                                                                                                                                                                                                             |
| B-05 | **Launch request** → **Confirm & launch**.               | You land on the request page. Labelled boxes show **Deadline**, **Template** `Project Budget (v1)` and **Group** `Project Reporting`. **Templates** now lists _Project Budget_.                                                                                                                                                                                                    |

## C. Template from a file of headers only (2.6)

| ID   | Steps                                                                                          | Expected                                                                                                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C-01 | **Templates** → **New template** → **Import columns from Excel** → `headers-only-import.xlsx`. | No rows, yet **Budget** is suggested as Currency (from the column's format) and **Status** as Dropdown `Not started, In progress, Done` (from its dropdown). **Notes** is Text. |
| C-02 | **Use these columns**, name it `Status Tracker`, **Save template**.                            | `Status Tracker` is listed with `v1` and "0 requests" under Used by. It is deleted in G-01.                                                                                     |

## D. The officer types and imports amounts (1.3, 3.2)

Sign in as **Sarah** → **Worksheets** → _Project Budget_.

| ID   | Steps                                                                                                                                                                    | Expected                                                                                                                                                                                                                                            |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | Look at the grid.                                                                                                                                                        | Pre-filled: Budget `$4,500,000.00`, Spend to date `$1,250,000.50`, Savings `$1,200.00`, right-aligned. Status, Region and Priority are dropdowns with their Excel choices (Region offers North … Central).                                          |
| D-02 | In **Spend to date** type `S$1,234.5` and press Tab. Then in **Savings** type `(5)` and Tab. Then in **Budget** type `10` and Tab.                                       | They show as `$1,234.50`, `-$5.00` and `$10.00`, and the status reaches **Autosaved**. Reload: the values are kept.                                                                                                                                 |
| D-03 | In **Budget** type `lots` and Tab. Set **Project** `Budget Review` and the approvers **Head Lim**, **Deputy Director Faisal** and **Director Chen**. **Submit to Head**. | Refused. A red box at the top lists "Budget must be an amount, such as $1,234.50"; the Budget cell is tinted red and shows the same message on hover. Type `$4,600,000` in Budget (shows `$4,600,000.00`), **Submit to Head**: "Submitted to Head". |
| D-04 | Sign in as **Aisha** → _Project Budget_ → **Import Excel** → `worksheet-budget-import.csv`.                                                                              | The worksheet fills from the second data row: Budget `$4,750,000.50`, Spend to date `$1,300,000.00`, Savings `-$250.00`, Status At risk. A report lists "Row 2: Budget must be an amount, such as $1,234.50".                                       |

## E. Approval, Master Worksheet, download, and pre-fill with amounts (2.8, 2.9, 2.7)

| ID   | Steps                                                                                                                                                                            | Expected                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| E-01 | Approve Sarah's _Project Budget_ at each level: sign in as **Head Lim**, then **Deputy Director Faisal**, then **Director Chen**, and each time **Reviews** → open it → approve. | Head and DD get "Approve and send to …" with a plain confirmation and no remark box. Director Chen gets **Approve (final)** → "Approved. It goes to the PMO."                                                                                                                                                                                                                                                                                                                  |
| E-02 | Sign in as **Pat** → _Project Budget_ → **Master Worksheet**.                                                                                                                    | One row (Sarah's). Amounts show as `$4,600,000.00` etc., right-aligned. The only **Download** button is in this tab (none at the top right of the page).                                                                                                                                                                                                                                                                                                                       |
| E-03 | **Download** and open the file in Excel.                                                                                                                                         | `Project_Budget_<yyyymmdd>.xlsx`. Budget, Spend to date and Savings show as `$4,600,000.00` and are **numbers**: select them and Excel's status bar shows a Sum. Savings shows `-$5.00`. Headcount is a plain number.                                                                                                                                                                                                                                                          |
| E-04 | **New Request ▾** → **Use existing template** → _Project Budget_. **Pre-fill from** → **Data from an Excel file** → **Upload Excel** → `prefill-budget-bad.csv`.                 | A box next to the button, "prefill-budget-bad.csv cannot be used…", lists "Sarah Tan: Budget must be an amount, such as $1,234.50", "Aisha Rahman: Status must be one of: On track, At risk, Delayed" and "Rahim Osman: Budget must be an amount, such as $1,234.50" (`US$` is not read).                                                                                                                                                                                      |
| E-05 | **Upload Excel** → `prefill-budget.csv`.                                                                                                                                         | "Read 5 rows from prefill-budget.csv", no warnings, and the card shows "prefill-budget.csv: 5 rows". Preview: Sarah Budget `$5,000,000.00`; Aisha Spend to date `-$2,500.00` and Savings `$0.00` (`$0.004`, kept to the cent); Rahim Spend `-$35,000.00` and Savings `-$5.00`; Bryan Budget `$28,400,001.00` (`.999` rounds up), Status `At risk`, Region `West`, Priority `Low` (typed in lower case); Nicole Spend `$0.00`, Savings `-$1.00`. **Cancel** and leave the page. |

## F. Look-alike characters in names and headers (279f81f)

`prefill-lookalike.xlsx` looks normal in Excel, but its text carries characters you cannot see.

| Cell                | What is hidden in it                                | Matched before 279f81f? |
| ------------------- | --------------------------------------------------- | ----------------------- |
| `Sarah Tan`         | a non-breaking space between the names              | yes                     |
| `Aisha Rahman`      | a zero-width space at the end                       | **no**                  |
| `Rahim Osman`       | a byte-order mark at the start                      | yes                     |
| `Ｂryan Koh`        | a full-width `Ｂ` (as typed on a CJK keyboard)      | **no**                  |
| `Nicole   Chua`     | three spaces                                        | yes                     |
| `Open tickets`      | header with a zero-width space at the end           | **no**                  |
| `Uptime %`, `Trend` | headers with a non-breaking space / byte-order mark | yes                     |

| ID   | Steps                                                                                                                                                                                 | Expected                                                                                                                                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-01 | **New Request ▾** → **Use existing template** → _Metrics_. Name it `Look-alike check`. **Pre-fill from** → **Data from an Excel file** → **Upload Excel** → `prefill-lookalike.xlsx`. | "Read 5 rows from prefill-lookalike.xlsx" with **no** "Columns not in this template were skipped" or "No column for" warning: all three headers matched. The Open tickets values (7, 3, 5, 30, 16) are filled in. |
| F-02 | Choose _Project Reporting_.                                                                                                                                                           | All five rows show **Pre-filled** under the officers' real names. None show **Not ticked** or **Not in pre-fill**, and there is no red box.                                                                       |
| F-03 | **Launch request** → **Confirm & launch**.                                                                                                                                            | It launches with 5 worksheets: the server matched the names the same way. Open Bryan's row in **Submission Tracking**: Uptime % 96.1, Open tickets 30, Trend Down.                                                |

## G. Delete a template (1.7)

| ID   | Steps                                                                                                                                                                            | Expected                                                                                                                                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G-01 | **Templates** → **⋯** on _Status Tracker_ → **Delete**.                                                                                                                          | "Delete Status Tracker?": it permanently removes the template from the library, and "This cannot be undone." No requests are mentioned. **Delete template** → `Template "Status Tracker" deleted`, and it is gone from the list. |
| G-02 | **⋯** on _Metrics_ → **Duplicate**, name it `Delete race`, save. Open **New Request ▾** → **Use existing template** → _Delete race_ in one tab, and fill in a name.              | Ready to launch.                                                                                                                                                                                                                 |
| G-03 | In a **second tab**, **Templates** → **⋯** on _Delete race_ → **Delete** → confirm. Back in the first tab choose _Project Reporting_, **Launch request** → **Confirm & launch**. | Refused: a message "This template has been deleted. Choose another template." (also in the red box at the top), and the page refreshes with no template chosen. No request was created.                                          |
| G-04 | **Templates** → **⋯** on _Project Budget_ → **Edit**, then the **Delete** button at the top right.                                                                               | The confirmation adds "The 1 request launched with it do not change: they keep their worksheets and their own copy of its columns." Confirm: you land on **Templates** and it is gone.                                           |
| G-05 | Open the _Project Budget_ request.                                                                                                                                               | Unchanged: **Template** still reads `Project Budget (v1)`, the Master Worksheet still has Sarah's row, and **Download** still works. Sign in as **Aisha**: her _Project Budget_ worksheet still opens and saves.                 |
| G-06 | As **Pat**, **New Request ▾** → **Use existing template**.                                                                                                                       | Neither _Project Budget_, _Status Tracker_ nor _Delete race_ is offered.                                                                                                                                                         |
| G-07 | **Audit**.                                                                                                                                                                       | `Deleted template "Project Budget" (v1), used by 1 request(s)`, and the same for _Status Tracker_ and _Delete race_ with 0 requests, each with Pat as the actor.                                                                 |

## H. Deadline passed: no lock box, red Deadline (279f81f)

Close the _Project Budget_ request's deadline now, from a second terminal:

```bash
docker compose exec db psql -U xsemble -d xsemble -c \
  "update collation_requests set deadline_at = now() - interval '1 minute' where name = 'Project Budget';"
```

It prints `UPDATE 1`.

| ID   | Steps                                                                                                             | Expected                                                                                                                                                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H-01 | As **Aisha**, reload her _Project Budget_ worksheet and try to edit a cell.                                       | The **Deadline** box reads "Closed …" in red. There is **no** "The deadline has passed" box any more. The cells cannot be edited.                                                               |
| H-02 | Run `npm run jobs:deadlines` in the second terminal. As **Pat**, open _Project Budget_ → **Submission Tracking**. | Sarah: **Approved**. Aisha (imported values, never submitted): **Auto-approved** with `$4,750,000.50`. The other three (pre-filled drafts): **Auto-approved**. The request shows **Completed**. |

## I. Earlier commit (ed3c168): where it is covered

These are already in [`TEST-PLAN.md`](TEST-PLAN.md); run those rows rather than repeating them here.

| Change                                                   | Test plan rows         |
| -------------------------------------------------------- | ---------------------- |
| Pre-fill never changes who is ticked; exact match needed | L-06 – L-08, L-21      |
| Edit the chosen group from the launch page               | L-22 – L-24            |
| Duplicate template name caught on the launch page        | L-13, T-03             |
| Errors checked on submit, summary at the top             | T-02, G-02, L-04, L-18 |
| Labelled facts on request and worksheet pages            | R-04, R-06, M-05       |
| Approve is a plain confirmation; Return needs a reason   | V-04 – V-06            |
| Copied templates keep no "based on" link                 | T-10, L-10             |
| Delete a request                                         | X-01, X-02, X-04       |
