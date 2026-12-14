# xSemble User Guide

This guide shows you how to use xSemble, whatever your role. Start with
[Getting started](#2-getting-started) and [Key ideas](#3-key-ideas), then go to the chapter for
your role.

| If you…                                   | Read                                                    |
| ----------------------------------------- | ------------------------------------------------------- |
| fill in worksheets for your project       | [Chapter 4: Officers](#4-for-officers-pmcs)             |
| approve other people's worksheets         | [Chapter 5: Approvers](#5-for-approvers)                |
| run collation exercises                   | [Chapter 6: PMO](#6-for-the-pmo)                        |
| manage accounts                           | [Chapter 7: Super admin](#7-for-the-super-admin)        |
| need to prepare an Excel file             | [Chapter 8: Spreadsheets](#8-working-with-spreadsheets) |
| see a message and are not sure what to do | [Chapter 9: Messages](#9-messages-and-what-to-do)       |

Many people have more than one role. For example, you might fill in your own worksheet on one
request and approve a colleague's on another. Read every chapter that applies to you.

---

## Contents

1. [What xSemble does](#1-what-xsemble-does)
2. [Getting started](#2-getting-started)
3. [Key ideas](#3-key-ideas)
4. [For Officers (PMCs)](#4-for-officers-pmcs)
5. [For approvers](#5-for-approvers)
6. [For the PMO](#6-for-the-pmo)
7. [For the super admin](#7-for-the-super-admin)
8. [Working with spreadsheets](#8-working-with-spreadsheets)
9. [Messages and what to do](#9-messages-and-what-to-do)
10. [Frequently asked questions](#10-frequently-asked-questions)
11. [Quick reference](#11-quick-reference)

---

## 1. What xSemble does

xSemble collects product data from Officers across PMG, gets it approved, and combines it into one
spreadsheet. It replaces emailing Excel files back and forth.

Every collation exercise follows the same path:

```
 PMO                    Officers                Approvers                  PMO
 ───                    ────────                ─────────                  ───
 Designs a template  →  Each fills in one   →   Each level approves   →    Downloads every
 and launches a         worksheet, names        in turn (for example       approved worksheet
 request to a group     the project, picks      Head → DD → Director),     as one Master
 with a deadline        approvers, submits      or returns it              Worksheet (.xlsx)
```

At the deadline, xSemble closes the exercise for you: anything still waiting is approved
automatically, so the PMO always gets a complete set.

xSemble does **not** send emails or notifications. Check the app: badges in the header tell you
when something needs you.

---

## 2. Getting started

### 2.1 Get your account

You cannot sign up yourself. Ask the super admin (your xSemble administrator) for an account.
They will send you a **one-time setup link**.

1. Open the setup link. It works **once** and **expires after 72 hours**.
2. Choose a password of **at least 12 characters** and enter it twice.
3. Select **Set password**. You return to the sign-in page.

If the link has expired or was already used, you see "This link cannot be used". Ask the super
admin for a new one.

### 2.2 Sign in

1. Go to xSemble and enter the **email** your administrator registered and your **password**.
2. Select **Sign in**.

If the email or password is wrong, xSemble says "The email or password is not correct. Check them
and try again." For your security, it gives the same message whatever the reason, including when
an account is locked or disabled.

- **Five wrong passwords in a row lock your account for 15 minutes.** Wait, then try again, or ask
  the super admin for a reset link.
- You stay signed in for **12 hours**, then need to sign in again.
- Signing in on another browser does not sign you out here. Changing your password does sign out
  your other browsers.

### 2.3 Find your way around

After you sign in, xSemble opens the page that matters most to you:

| You are…                              | You land on    |
| ------------------------------------- | -------------- |
| a PMO                                 | **Requests**   |
| the super admin                       | **Accounts**   |
| an approver with worksheets to review | **Reviews**    |
| everyone else                         | **Worksheets** |

The header shows only the pages you can use:

| Menu item      | Who sees it         | What it is for                             |
| -------------- | ------------------- | ------------------------------------------ |
| **Requests**   | PMO                 | Launch and track collation requests        |
| **Templates**  | PMO                 | Design reusable worksheet layouts          |
| **Groups**     | PMO                 | Keep lists of Officers to send requests to |
| **Worksheets** | Officers            | Your own worksheets, one per request       |
| **Reviews**    | Approvers           | Worksheets you approve                     |
| **Accounts**   | Super admin         | Create and manage accounts                 |
| **Audit**      | PMO and super admin | The history of who did what, and when      |

**Badges** show work waiting for you:

- The number on **Worksheets** counts your worksheets that were **returned** to you for changes.
- The number on **Reviews** counts worksheets **waiting for your decision**.

Select your **name** in the top-right corner to see your roles, **Change password** or **Sign
out**.

### 2.4 Change your password

1. Select your name, then **Change password**.
2. Enter your current password, then your new password twice (at least 12 characters, and
   different from your current one).
3. Select **Change password**. Any other browser where you are signed in is signed out.

Forgot your password? Ask the super admin for a reset link (see [7.5](#75-reset-a-password)).

---

## 3. Key ideas

A few words come up everywhere in xSemble.

| Word                  | What it means                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Template**          | The design of a worksheet: its columns (fields), their types, and which are required. Reused for many exercises.                           |
| **Collation request** | One exercise: a template sent to a group of Officers, with a deadline and approval levels. Sometimes called an "exercise".                 |
| **Worksheet**         | One Officer's answers for one request: a single row of values, one per column.                                                             |
| **PMC**               | The Officer who fills the worksheet. It is also the first column of every worksheet, which shows the Officer's name and cannot be changed. |
| **Project**           | The project the worksheet is about. The Officer names it before submitting.                                                                |
| **Group**             | A saved list of Officers that requests are sent to.                                                                                        |
| **Approval levels**   | The steps of approval for a request, in order, such as **Head → DD → Director**. The PMO sets them.                                        |
| **Approval chain**    | The people who approve one worksheet, one per level. The Officer chooses them.                                                             |
| **Remarks**           | A private conversation on a worksheet between the Officer and their approvers. **The PMO cannot see remarks.**                             |
| **Master Worksheet**  | All the approved worksheets of a request combined, one line per Officer. The PMO downloads it as an Excel file.                            |

### 3.1 Worksheet statuses

Every worksheet has a status that tells you where it is and whose turn it is.

| Status            | Whose turn                        | What it means                                                                                     |
| ----------------- | --------------------------------- | ------------------------------------------------------------------------------------------------- |
| **Draft**         | Officer                           | Being filled in. Not yet submitted.                                                               |
| **In review**     | The approver at the current level | Submitted. Shown with the level, for example "In review · DD".                                    |
| **Returned**      | Officer                           | An approver sent it back with a remark. When resubmitted, it goes straight back to that approver. |
| **Approved**      | Nobody                            | Approved at every level. It is in the Master Worksheet.                                           |
| **Auto-approved** | Nobody                            | Approved automatically at the deadline. It is in the Master Worksheet.                            |
| **Not submitted** | Nobody                            | The deadline passed and the worksheet was empty. It is left out of the Master Worksheet.          |

A **Resubmitted** tag shows that a worksheet was returned and sent again.

### 3.2 How approval works

```
 Officer submits ─► Head approves ─► DD approves ─► Director approves ─► Approved
                        │               │               │
                        └── or returns ─┴── or returns ─┘
                                 │
                                 ▼
                    Officer fixes it and resubmits
                    (it goes straight back to the level that returned it;
                     earlier approvals still count)
```

- Only the approver at the **current level** can approve, return or change the worksheet.
- Approving at the last level makes the worksheet **Approved**.
- Returning needs a reason, which the Officer sees in the remarks.

The **Approval progress** panel on every worksheet lists each approval level: who has approved and
when, the level it is with now, the level that returned it, and the levels still to come. The
worksheet's status at the top shows whether it is approved.

Lists of worksheets (your Worksheets, Reviews, and the PMO's Submission Tracking) show the same in
their **Approval** column: where the worksheet is, over a bar with one segment per level. Green is
approved, blue is the level it is with now, orange is the level that returned it, and grey is
still to come or closed by the deadline. Point at the bar to see each level, its approver and when
they approved.

### 3.3 Deadlines

- A deadline is a date. It closes at **11:59pm Singapore time** on that day.
- **At the deadline, every worksheet locks.** Nobody can edit, submit, approve, return or write
  remarks any more.
- Shortly after, xSemble closes the exercise:
  - worksheets **in review** (at any level) become **Auto-approved**, and approvals already given
    stay on record;
  - **Draft** or **Returned** worksheets with **any values filled in** become **Auto-approved**
    as they are, blanks included;
  - **empty** worksheets become **Not submitted**.

So submit before the deadline, and approvers should decide before it too.

### 3.4 Dates and saving

- Dates show as "1 January 2026" and times as "3:30pm".
- Worksheets **save automatically** a moment after you stop typing. The worksheet shows
  **Autosaved**, **Unsaved changes** or **Not saved**. If you try to leave with unsaved changes,
  your browser asks you to confirm.

---

## 4. For Officers (PMCs)

You are an Officer when the PMO sends you a request. You fill in one worksheet for it, choose who
approves it, and submit.

### 4.1 Your inbox

Select **Worksheets** to see every worksheet assigned to you, one per request.

At the top are counts: **All requests**, **Needs attention** (returned to you), **Drafts** and
**In review**. Each row shows the request, template, project, department, deadline, status and
where it is in approval. The project says "Not set yet" until you name it.

To find a worksheet:

- **Search** by request name or project.
- **Filter** by status (Returned, Draft, In review, Approved / closed) or deadline (**Due this
  week**, **Overdue**).
- **Sort** by **Earliest deadline** (most urgent first), **Latest deadline**, **Oldest
  submitted** or **Request name**.

A **new remark** indicator shows when an approver has written to you.

Select a row to open the worksheet.

### 4.2 Your worksheet page

The worksheet page has these parts:

| Part                   | What it does                                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------- |
| Request details        | The request's name and description from the PMO, with the deadline and status as badges at the top right |
| **Submission details** | Your **Project** and your **approvers**, one per level                                                   |
| **Worksheet**          | The grid where you enter values                                                                          |
| **Approval progress**  | Where the worksheet is in its approval chain                                                             |
| **Remarks**            | Your private conversation with your approvers                                                            |

If the page says "Read only. It is not with you at the moment.", the worksheet is with an
approver, or the deadline has passed.

### 4.3 Fill in the worksheet

The worksheet works like a one-row spreadsheet. The first column, **PMC**, shows your name and is
locked. Each other column is a field from the template, with a letter (A, B, C …) like Excel.
Required columns are marked.

**Entering values**

- Select a cell and type. Press **Tab** to move to the next cell.
- **Enter**, **Tab** or clicking elsewhere keeps what you typed. **Escape** undoes your typing in
  that cell.
- Your values may have come **pre-filled** by the PMO (for example, last quarter's approved
  answers). Check and update them.

**What each column accepts**

| Type         | Type it like this                                                        | Shown as        |
| ------------ | ------------------------------------------------------------------------ | --------------- |
| **Text**     | Anything                                                                 | As typed        |
| **Number**   | `1250` or `1,250`                                                        | 1250            |
| **Currency** | `10`, `$10`, `S$1,234.50`, `SGD 5`, `-5`, or `(5.00)` for a negative     | `$1,234.50`     |
| **Date**     | Pick from the calendar, or type `29/10/2026` (day first) or `2026-10-29` | 29 October 2026 |
| **Dropdown** | Choose one of the listed options                                         | The option      |

Currency is always Singapore dollars, kept to the cent.

If a value does not suit its column (for example, letters in a Number column), xSemble keeps what
you typed but highlights the cell. You must fix it before you can submit.

**Pasting from Excel**

Copy a row of cells in Excel, select the cell where the first value should go, and paste
(**Ctrl+V** or **⌘+V**). The values fill across to the right, one per column. Values that do not
fit the number of columns are left out. Only the first row of what you copied is used.

**Importing from Excel**

If you already have the data in a spreadsheet:

1. Select **Import Excel** on the worksheet.
2. Choose an `.xlsx` or `.csv` file (at most 10 MB).
3. xSemble matches the file's column headers to the worksheet's columns **by name** (ignoring
   capitals and spacing). The first row of the file must be the headers.
4. The worksheet fills from the **first valid row**. A row with an invalid value is skipped and
   reported (for example "Row 2: Budget must be an amount, such as $1,234.50"). Any further rows
   are reported as not imported, because a worksheet holds one row.
5. Check the values. They are saved as a draft; nothing is submitted.

See [8.4](#84-importing-into-your-worksheet) for how to prepare the file.

### 4.4 Set your project and approvers

In **Submission details**:

1. Enter your **Project** (for example, "HR Portal 2").
2. For each approval level (for example **Head**, **DD**, **Director**), search for the person by
   name or email and choose them.

Rules for approvers:

- They must have an **active xSemble account**. The search only shows people who do.
- You **cannot choose yourself**.
- **Each level needs a different person.**
- You can change your approvers **until you first submit**. After that they are fixed, so a
  returned worksheet always goes back to the same people.

These details save with your draft, so you can set them whenever you like before submitting.

### 4.5 Submit

When the worksheet is complete, select **Submit to <first level>** (for example **Submit to
Head**). xSemble checks that:

- your project is entered and every level has an approver;
- the worksheet is not empty;
- every **required** column is filled, and every value suits its column.

If anything is missing, a red summary at the top lists every problem, and each problem cell or
field is highlighted. Select a problem in the summary to go straight to it. Fix them and submit
again.

Once submitted, the worksheet shows "Submitted. Your approvers review it in turn." and becomes
read-only while it is with your approvers. Follow it in **Approval progress**.

### 4.6 Write remarks

Use **Remarks** to explain something to your approvers (for example, why a figure changed).

1. Type in the remarks box. Your draft is kept on this browser if you leave the page.
2. Select **Add remark**, or press **⌘/Ctrl + Enter**.

Things to know:

- You can write remarks while the worksheet is a **Draft** or **Returned**.
- **Your remarks are shared with your approvers when you submit.** Until then, only you can see
  them, and you can edit or delete them.
- Once shared, a remark cannot be changed.
- **The PMO cannot see remarks.** They are only between you and your approvers.
- Each remark shows who wrote it, their role (Officer, or the approver's level), and when.

### 4.7 When your worksheet is returned

If an approver returns your worksheet:

- Its status becomes **Returned**, and the **Worksheets** badge counts it under **Needs
  attention**.
- The worksheet shows **Changes requested by <level>** with the approver's reason.
- The full remarks history stays in **Remarks**.

To fix and resubmit:

1. Read the remarks and change the values. Reply in **Remarks** if you need to explain.
2. Select **Resubmit to <level>**.

It goes **straight back to the approver who returned it**. Levels that already approved do not
need to approve again. The worksheet is tagged **Resubmitted**.

### 4.8 At the deadline

At 11:59pm Singapore time on the deadline, your worksheet locks.

- If you submitted it, or filled in any values, it becomes **Auto-approved** as it is.
- If you left it empty, it becomes **Not submitted** and is left out of the PMO's results.

---

## 5. For approvers

You are an approver when an Officer chooses you for a level of their worksheet's approval chain.
You can open a worksheet only after it has been submitted.

### 5.1 Your review queue

Select **Reviews** to see every worksheet that has you in its approval chain, with one card for
each collation request. The page has two sections:

- **Active collation requests**: requests whose deadline has not passed, soonest deadline first.
  This is where your work is. The section says how many worksheets need your attention. Each
  card starts open; select its name to close it, for example to shorten a long list. Closing a
  card clears anything you ticked in it.
- **Past collation requests**: requests whose deadline has passed, most recent first. Every
  worksheet in them has been decided, so none needs you. Each card starts closed; select its name
  to open it and look back.

An active request's card shows:

- its name with an **Open** badge (past requests show **Closed**);
- the **Group** it was sent to and its **Deadline**, with the time left, for example "12 days
  left" or "Due today" (red when 3 days or less are left);
- at the top right, how many of your worksheets in it are fully approved, for example "1 of 4
  fully approved", over a short green bar;
- a table of your worksheets in it.

Each row shows the **Officer**, the **Project**, the **Approval progress** and the **Status**,
and when it was **Submitted**. **Approval progress** starts with the Officer's step (**Submitted**
once they have sent it, **With officer** while it is theirs to send, or **Not submitted** if the
deadline came first), then shows each approval level in order, with your level marked "(you)": a green tick for a step that is done, a blue dot for the
level that has it now, an orange arrow for the level that returned it, and grey for steps still to
come. Point at it to see who approved each level and when. The **Status** is said from your side:
**Awaiting you**, **With** a level (for example **With DD**), **With officer**, **Approved by
all**, **Auto-approved** or **Not submitted**.

To find a worksheet, use the search and the filter above the cards. They apply to every card, and
a card with nothing that matches is hidden.

- **Search** by request, Officer, project, department or group.
- **Filter** by **Status** (**Awaiting you**, **With other levels**, **With officer** (not
  submitted yet, or returned), **Approved**).

**See a worksheet's values.** Select a submitted worksheet's row (or the arrow at its start) to see
its values under it, read-only. If the worksheet has more columns than fit, scroll sideways inside
it; the buttons under it stay where they are. From there:

- **Approve**, at the bottom right, approves it after a confirmation that says where it goes next,
  when it is at your level (see [Approve](#53-approve)).
- **Open worksheet** opens its page, where you can correct values, write remarks or return it.

**Worksheets not submitted yet.** Once an Officer names you as an approver, their worksheet is
listed under its request even before they submit it, as **With officer**. You cannot see its
values or open it until they submit it: the values are still theirs to change. If the deadline is
close, remind the Officer to submit, because a worksheet with values is auto-approved at the
deadline without review. The Officer can change their approvers until they first submit, so such a
worksheet can leave your list.

A worksheet is **Awaiting you** when it is at your level now. The **Reviews** badge in the header
counts these. You can tick several in a card and approve them together (see
[Approve several at once](#approve-several-at-once)).

### 5.2 Review a worksheet

Select **Open worksheet** under a row to open the worksheet. You see the Officer, the request
details, the values, **Approval progress** and **Remarks**.

- When it is **at your level**, you can correct values, write remarks, and approve or return it.
- Otherwise it is **read-only**: for example, it is still with an earlier level, already
  approved, or returned to Officer.

**Correcting values.** While it is at your level, you can change any value in the grid. Changes
save automatically. Each correction is recorded in the audit history with the columns you changed,
and the worksheet shows who last edited it and when. You cannot change the Officer's project or
approvers.

### 5.3 Approve

1. Select **Approve and send to <next level>**, or **Approve (final)** at the last level.
2. Confirm.

No remark is needed. If you want to add a comment, write it in **Remarks** before approving.

- At an earlier level, the worksheet moves on to the next approver.
- At the last level, it becomes **Approved** ("Approved. It goes to the PMO.") and appears in the
  Master Worksheet.

#### Approve several at once

On **Reviews**, each worksheet awaiting you has a checkbox. Worksheets at other levels, with the
Officer, finished or in past requests have none.

1. In a request's card, tick the worksheets to approve. The checkbox in the table's header ticks
   every worksheet awaiting you in that card.
2. Once you tick one, **Approve selected** appears in the card's header, showing how many you
   ticked, for example **Approve selected (2)**. Select it.
3. Check the list: it shows each worksheet under where it goes next (the next level, or the PMO
   for a final approval). Select **Approve** to confirm.

Each worksheet is approved at your level, exactly as if you approved it on its own page. Changing
the search or the filter clears your ticks, so you only approve what you can see.

If a worksheet changed after you selected it (for example, it was returned in another window, or
its deadline passed), it is not approved. An orange box above the list names each one and says
why; the others are still approved.

To return a worksheet, open it: each return needs its own reason.

### 5.4 Return to the Officer

If something needs to change:

1. Select **Return to officer**.
2. In the dialog, explain what needs to be corrected. **A reason is required.**
3. Select **Return to officer**.

The reason is posted to the remarks, the status becomes **Returned**, and the Officer is told what
to fix. When they resubmit, the worksheet comes **straight back to you**.

### 5.5 Remarks as an approver

- You can write remarks while the worksheet is **at your level**.
- Your remarks are shared with the Officer and the other approvers **when you approve or return**.
  Until then, only you can see them, and you can edit or delete them.
- You can read all shared remarks from every level.

### 5.6 At the deadline

If a worksheet is still waiting for you at the deadline, it locks and is **Auto-approved**.
Approvals already given stay on record. Decide before the deadline if you want your decision to
count.

---

## 6. For the PMO

As a PMO, you run collation exercises: you design templates, keep groups of Officers, launch
requests, follow progress and download the results.

### 6.1 Templates

A template is a reusable worksheet design: a name and a list of columns. Select **Templates** to
see the library. Search by template or field name. Each template's "⋯" menu offers **Launch**,
**Duplicate**, **Edit** and **Delete**.

#### Create a template

1. Select **New template**.
2. Enter a **Template name**. It must be unique.
3. Add columns. For each one, set:
   - **Field name**: the column heading Officers see. Unique within the template.
   - **Field type**: **Text**, **Number**, **Currency**, **Date** or **Dropdown** (see
     [4.3](#43-fill-in-the-worksheet) for what each accepts).
   - **Required**: whether Officers must fill it in before submitting.
   - **Dropdown values**: for a Dropdown, the options, separated by commas (for example
     `Low, Medium, High`). At least one is needed.
4. Use **Move up** and **Move down** to reorder columns, and remove any you do not need.
5. Check the **Preview** to see what Officers will see. You can type in it to try it out; nothing
   is saved.
6. Select **Save template**.

Every worksheet also starts with a built-in **PMC** column holding the Officer's name. You do not
add it.

#### Create a template from an Excel file

If you already have a spreadsheet with the right headers:

1. On a new template, select **Import columns from Excel** and choose the file.
2. xSemble reads the headers. **The first column is always the PMC (the Officer's name)** and never
   becomes a field. Every other header becomes a field, in the same order.
3. xSemble suggests a type for each column:
   - an Excel dropdown on the column → **Dropdown** with the same choices;
   - cells formatted as Currency or Accounting, or values written like `$4.50` → **Currency**;
   - all numbers → **Number**; all dates → **Date**;
   - a small set of repeated values → **Dropdown**;
   - anything else → **Text**.
4. For each column, you can untick **Include**, rename it, change its type, or mark it required.
5. Blank, duplicate or unsupported headers are flagged. Rename or exclude them.
6. Select **Use these columns**, then save.

#### Edit a template

Open a template (or "⋯" → **Edit**), change it, check the preview, and select **Save changes**.

Edits apply to **future** requests only. Requests already launched keep a copy of the
template's fields as they were at launch. If someone else saved the same template while you were editing, xSemble asks you
to reload so you do not overwrite their changes.

#### Duplicate a template

"⋯" → **Duplicate** creates a separate copy named "<name> (copy)". Rename it and change its
columns, then save. The original is unchanged, and the copy has no link to it.

#### Delete a template

"⋯" → **Delete**, or **Delete** on the template's page. The confirmation tells you how many requests
were launched with it. Those requests keep their worksheets and their own copy of the template.
This cannot be undone.

### 6.2 Groups

A group is a saved list of Officers. You send every request to one group. Select **Groups** to see
them.

#### Create a group

1. Select **New group** (or **+ New group** while launching a request).
2. Enter a **Group name**. It must be unique.
3. Add members in any of these ways:
   - **Search** the people directory by name or email and select a person. People already in the
     group are not offered again.
   - Add a **new person** by typing their full name, email and (optionally) department. They are
     added to the directory straight away, but do not get an account until the super admin
     activates one.
   - Select **Upload CSV or Excel** to add a list with the columns **Name**, **Email** and **Department**. Rows
     with a missing or invalid email, or a person listed twice, are reported and skipped ("Some
     rows were skipped").
4. Select **Create group**.

A group needs at least one member. Each person can be in it once. Groups hold only people: each
Officer chooses their own project and approvers on their worksheet.

#### Edit or delete a group

"⋯" → **Edit** opens the same dialog. You can rename the group and add or remove members. Changes
apply to **future** requests; requests already launched keep their worksheets.

"⋯" → **Delete** removes the group. Launched requests keep their worksheets, but you can no longer
add Officers to them from that group.

### 6.3 Launch a collation request

Select **Requests**, then **New Request**, and choose how to start:

| Choice                     | Use it when                                                                                    |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| **Use existing template**  | A saved template is exactly right. It is used unchanged.                                       |
| **Copy existing template** | A saved template is nearly right. You edit a copy for this request; the original is unchanged. |
| **Start from blank**       | You need new columns, designed by hand or imported from Excel.                                 |

You can also launch from a template's "⋯" menu → **Launch** on the Templates page.

Everything happens on **one page**. Nothing is saved until you launch, so you can leave at any time
without creating anything. A new or copied template is saved to the Templates page only when the
request launches.

Work down the page:

**1. Request details**

- **Template**: choose the template (or name the copy or new template).
- **Exercise name**: defaults to the template's name. Change it, for example "Product Metrics Q4".
- **Description**: what Officers need to know about this exercise (optional).
- **Deadline date**: pick a date, or enter **Deadline (days from today)**. It closes at 11:59pm
  Singapore time.
- **Approval levels**: **Head**, **DD** and **Director** by default. Rename, add (up to 10),
  reorder or remove levels. At least one is needed, and names must be different.
- For **Start from blank**, you can **Import columns from Excel** here.

**2. Columns and preview**

For a copy or a new template, edit the columns here (as in [6.1](#61-templates)). **What officers
will see** shows the worksheet as Officers will see it.

**3. Pre-fill method**

Choose how worksheets start:

| Option                      | What happens                                                                                                            |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Blank worksheets**        | Every Officer starts empty.                                                                                             |
| **Data from an Excel file** | Select **Upload Excel**. Each row fills one Officer's worksheet. See [8.3](#83-pre-filling-a-request).                  |
| An earlier request          | Listed by name, date and how many were approved. Each Officer starts with their **approved** answers from that request. |

Earlier requests are offered when you use or copy a saved template (requests on that template). A
template made from blank has none. When copying values from an earlier request, xSemble matches
columns by name and keeps a value only if it still fits the column (for example, a Dropdown value
that is no longer an option is dropped).

With either pre-fill source, **the ticked recipients must be exactly the Officers in the data.**
xSemble lists anyone missing or extra and will not launch until they match. Pre-fill never
changes your recipients; you do.

Pre-filled worksheets are ordinary drafts. Officers can change anything before submitting.

**Dataset preview** shows every worksheet the launch will create, one row each: the PMC (Officer),
whether it is **Pre-filled**, **Blank**, **Not in pre-fill** or **Not ticked**, and its starting
values. Search and page through it to check.

**4. Recipients**

1. **Choose a group**. Everyone in it is ticked.
2. Untick anyone who should not receive this request.
3. Need to change the group? **Edit group** opens it without leaving the page (changes are saved
   to the group for every later request). **New group** creates one.

**5. Launch**

Select **Launch request**. If anything is missing or wrong, a red summary at the top lists every
problem ("Fix these before you launch"); select a problem to go to it. When everything is right, a
confirmation shows the request name, number of recipients, deadline and approval levels. Select
**Confirm & launch**.

Each ticked Officer now has a Draft worksheet in their **Worksheets** inbox.

### 6.4 Follow progress

**The Requests page** lists every request with:

- its status: **In progress**, **Completed** (every worksheet approved or auto-approved) or
  **Overdue** (deadline passed with worksheets not approved);
- progress as approved / total, with the number submitted beside it.

Counts at the top show **All requests**, **In progress**, **Completed** and **Overdue**. Each
request's "⋯" menu offers **View**, **Download** (once Completed) and **Delete**.

**A request's page** shows its deadline, template, group and approval levels, plus
counts of **Recipients**, **Not submitted / returned**, **In review** and **Approved**. It has two
tabs:

- **Master Worksheet**: the approved results (see [6.6](#66-the-master-worksheet)).
- **Submission Tracking**: every worksheet with its Officer, project, department, approval stage
  (the level it is with and its approver, who returned it, or the outcome), submission date and
  status. Filter by status and search by Officer or project. Select a row to see that worksheet,
  read-only, with its approval progress.

You can follow up with the Officer or approver named in the tracking.

> **Remarks are private.** As PMO you cannot see the remarks between Officers and their
> approvers.

### 6.5 Add Officers after launch

Before the deadline, select **Add officers** on the request's page and tick more members of the
request's group. They get blank Draft worksheets with the same deadline. People who already have a
worksheet in the request are shown as "Already in this request". To add someone who is not in the
group, first add them to the group ([6.2](#62-groups)).

### 6.6 The Master Worksheet

The **Master Worksheet** tab shows every **Approved** and **Auto-approved** worksheet, one line per
Officer: the **PMC**, the **Project**, then every column of the template.

Select **Download** to get it as an Excel file named `<request name>_<yyyymmdd>.xlsx`. Column names
and order are kept, Numbers stay numbers, and Currency columns are formatted as dollars, so you can
total them in Excel straight away.

You can download at any time; the file contains whatever is approved at that moment.

### 6.7 Delete a request

"⋯" → **Delete** on the Requests page, or **Delete** on the request's page. The confirmation tells
you how many worksheets (including approved ones) will be deleted with it. Officers and approvers
lose access, and remarks are deleted too. The template is kept. This cannot be undone.

### 6.8 Run a recurring exercise

For a quarterly or yearly exercise, reuse last time's data so Officers only update what changed:

1. **New Request** → **Use existing template** (or **Copy existing template** to adjust columns).
2. Under **Pre-fill method**, choose last time's request.
3. Choose the same group so the recipients match last time's Officers.
4. Check the **Dataset preview**, then launch.

### 6.9 Audit history

Select **Audit** to see who did what and when: template changes, group changes, launches,
submissions, approver corrections, approvals, returns and auto-approvals. Search by summary or
person, filter by type (**Templates**, **Groups**, **Requests**, **Submissions**), and page
through the results. Account events are visible only to the super admin.

---

## 7. For the super admin

The super admin manages who can use xSemble. This is a separate role from PMO: the super admin
account cannot be made a PMO. If you also do PMO work, ask for a second account with a different
email.

### 7.1 First sign-in

The super admin account is created automatically the first time xSemble starts, from settings your
system administrator provides. Sign in with that email and password. You land on **Accounts**.

### 7.2 The Accounts page

**Accounts** lists everyone in the people directory, with their account status:

| Status            | Meaning                                                             |
| ----------------- | ------------------------------------------------------------------- |
| **No account**    | In the directory (for example, from a group upload), cannot sign in |
| **Setup pending** | Account created; waiting for the person to use their setup link     |
| **Active**        | Can sign in                                                         |
| **Disabled**      | Switched off; cannot sign in                                        |

Search by name, email or department. Each person's "⋯" menu shows the actions available to them.

### 7.3 Create an account

1. Select **New account**.
2. Enter the person's **Full name** and **Email** (their sign-in).
3. Save. xSemble shows a **setup link**.
4. Select **Copy link** and send it to the person yourself (for example, by email or chat).
   xSemble sends no emails.

The link works once and expires after **72 hours**. You never see or choose their password.

If the email already belongs to someone in the directory, xSemble asks you to **activate** that
person instead.

### 7.4 Activate a person from the directory

People added to groups by the PMO are in the directory but have **No account**. To let them sign
in (for example, so an Officer can be chosen as an approver):

1. "⋯" → **Activate account**.
2. Copy the setup link and send it to them.

### 7.5 Reset a password

"⋯" → **Reset link** creates a new one-time link (72 hours). Earlier unused links for that person
stop working. Send the new link to the person. Setting a new password also unlocks a locked
account.

You cannot send a reset link to a disabled account (enable it first).

### 7.6 Grant or remove the PMO role

Use the **PMO** switch on a person's row. PMOs can create templates, manage groups and launch
requests. Only people with an account have the switch.

### 7.7 Disable or enable an account

"⋯" → **Disable account** stops the person signing in, and signs them out everywhere. Their past
work and audit history stay. "⋯" → **Enable account** lets them back in. The super admin account
cannot be disabled.

### 7.8 Audit history

As super admin, **Audit** also shows account events: accounts created and activated, links
issued, passwords set, PMO changes, disabling and enabling, sign-ins, failed sign-ins and
lockouts.

### 7.9 If you lose the super admin password

Ask your system administrator to run the password reset command on the server
(`npm run admin:reset-password`). It prints a one-time reset link for the super admin.

---

## 8. Working with spreadsheets

### 8.1 Rules for every file

- Use **Excel (`.xlsx`)** or **CSV (`.csv`)**. Other types are refused.
- Files must be **under 10 MB**, with at most **5,000 rows**.
- The **first row must be the column headers.**
- Headers are matched to column names **ignoring capitals, extra spaces and look-alike
  characters** (such as curly apostrophes or invisible characters copied from Word or Outlook).
  "Uptime %" matches " uptime % ".
- Completely blank rows are ignored. Blank cells stay blank.

### 8.2 The PMC column

In any file that holds **one row per Officer** (a template import or a pre-fill), the **first
column is the PMC: the Officer's name.** It is never a field. Names are matched the same forgiving
way as headers, so "Sarah Tan" matches " sarah tan ". Two recipients with exactly the same name
cannot be told apart for pre-fill.

```
PMC          | Uptime % | Open tickets | Trend
Sarah Tan    | 99.5     | 4            | Up
Aisha Rahman | 98.2     | 7            | Flat
```

### 8.3 Pre-filling a request

Used under **Pre-fill method** → **Data from an Excel file**.

- First column: the PMC. Other headers: the template's column names, in any order.
- **The whole file is refused if any of these is wrong**, with every problem listed:
  - no header matches a column;
  - a row has no PMC;
  - a value does not suit its column (for example text in a Number column);
  - an Officer is on more than one row.
- Headers that match no column, and columns with no header, are only **warnings**.
- The Officers in the file must be exactly the ticked recipients.
- Nothing is stored until you launch. Leaving the page discards the file.

### 8.4 Importing into your worksheet

Used by Officers with **Import Excel** on a worksheet.

- No PMC column is needed: headers just need to match the worksheet's column names.
- The first valid row fills the worksheet. Rows with invalid values are skipped and reported.

### 8.5 Uploading a group

Used in the group dialog. Columns: **Name**, **Email** and **Department** (Department is optional;
"Officer", "E-mail" and "Dept" are also understood). Every row needs a name and a valid email.

### 8.6 How values are read

| Column type | Accepted                                                                  | Not accepted           |
| ----------- | ------------------------------------------------------------------------- | ---------------------- |
| Number      | `42`, `1,250`, `-3.5`                                                     | `about 40`, `n/a`      |
| Currency    | `10`, `$10`, `S$1,234.50`, `SGD 5`, `-$5`, `(5.00)`, Excel currency cells | `USD 5`, `ten dollars` |
| Date        | Excel date cells, `29/10/2026`, `2026-10-29`, `29 Oct 2026`               | `31/02/2026`, `Q4`     |
| Dropdown    | Any listed option, in any capitals (`high` for `High`)                    | A value not listed     |
| Text        | Anything                                                                  | —                      |

---

## 9. Messages and what to do

xSemble's messages say what happened and what to do next. Here are the ones you are most likely
to see.

| Message                                                                                   | What to do                                                                                        |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| "The email or password is not correct. Check them and try again."                         | Check both. After 5 tries the account locks for 15 minutes; ask the super admin for a reset link. |
| "Too many attempts. Wait a few minutes and try again."                                    | Wait, then try again.                                                                             |
| "This link has expired or has already been used. Ask your administrator for a new one."   | Ask the super admin for a new setup or reset link.                                                |
| "Your session has ended. Sign in again to continue."                                      | Sign in again (sessions last 12 hours).                                                           |
| "This worksheet changed in another tab or window. Reload to continue."                    | Select **Reload**. Work in one tab at a time.                                                     |
| "This worksheet is not with you at the moment, so you cannot change it now."              | It is with someone else. Check **Approval progress**.                                             |
| "The deadline has passed, so this worksheet is locked."                                   | Nothing can change now. Contact the PMO if needed.                                                |
| "Enter your project and choose an approver for every level before you submit."            | Complete **Submission details**.                                                                  |
| "The worksheet is empty. Fill it in before you submit."                                   | Enter at least one value.                                                                         |
| "One cell needs fixing before you can submit…" / "Three cells need fixing…"               | Fix the highlighted cells.                                                                        |
| "You cannot approve your own worksheet. Choose someone else."                             | Pick another approver.                                                                            |
| "This person already approves at another level. Choose someone else."                     | Pick a different person for this level.                                                           |
| "This person does not have an active account. Choose someone else."                       | Pick someone else, or ask the super admin to activate them.                                       |
| "Your approvers cannot change after the worksheet has been submitted."                    | Approvers are fixed after the first submission.                                                   |
| "Add a remark that explains what needs to change."                                        | Enter a reason in the Return dialog.                                                              |
| "This remark can no longer be changed."                                                   | It has been shared. Write a new remark instead.                                                   |
| "The pre-fill data from <file> cannot be used. Fix the problems listed, then try again."  | Fix every listed problem in the file, or the recipient ticks, and try again.                      |
| "A template with this name already exists. Choose a different name."                      | Rename it.                                                                                        |
| "Someone else saved this template while you were editing. Reload to see their changes."   | Reload, then make your changes again.                                                             |
| "The file is too large. Upload a file under 10 MB." / "This type of file cannot be read…" | Save as `.xlsx` or `.csv` and make it smaller.                                                    |
| "Something went wrong on our side… contact support with the reference shown."             | Try again. If it keeps happening, send support the reference (for example `7KQ2M-X9D4T`).         |
| "xSemble could not be reached. Check your connection, then try again."                    | Check your network connection.                                                                    |

When a form has problems, a red summary at the top lists them all. Select a problem to jump to it.
Each problem field is also marked with its own message.

---

## 10. Frequently asked questions

**I do not see a request I expected.**
Requests appear in **Worksheets** only once the PMO has launched them and ticked you as a
recipient. Ask the PMO. A worksheet you approve appears in **Reviews** once its Officer names you
as an approver, and you can open it once they submit it. Requests whose deadline has passed are
under **Past collation requests**, closed: select a request's name to open its card.

**I cannot find my approver in the search.**
They need an active xSemble account. Ask the super admin to create or activate one.

**I picked the wrong approver and already submitted.**
Approvers are fixed after the first submission. Ask that approver to return the worksheet with a
remark, and contact the PMO if the chain must change.

**Can the PMO read our remarks?**
No. Remarks are only between the Officer and the approvers in the chain.

**Can I edit a remark after sending it?**
Only until the worksheet changes hands (you submit, or the approver decides). After that it is
shared and fixed.

**Do I need to fill in every column?**
Only the **required** ones, and only to submit. You can save a partial draft at any time.

**What happens if I miss the deadline?**
Your worksheet locks. If it has any values, it is auto-approved as it is. If it is empty, it is
marked Not submitted.

**Does editing a template change requests already sent?**
No. Each request keeps a copy of the template's fields as they were when it was launched.

**Can I send a request to people in two groups?**
A request goes to one group. Create a group with everyone you need (people can be in several
groups).

**Someone joined the team after I launched.**
Add them to the request's group, then use **Add officers** on the request's page before the
deadline.

**Where do I get notified?**
xSemble sends no emails. Check the badges on **Worksheets** and **Reviews**, and the new remark
indicators.

**I work in two tabs and got "changed in another tab".**
xSemble stops an older tab overwriting newer work. Reload, and keep one tab per worksheet.

---

## 11. Quick reference

### Officer

1. **Worksheets** → open the request.
2. Fill in the grid (type, paste from Excel, or **Import Excel**). It saves automatically.
3. **Submission details**: enter the **Project** and choose one approver per level.
4. **Submit to <level>**.
5. If **Returned**: read the remarks, fix, **Resubmit to <level>**.
6. Submit before 11:59pm Singapore time on the deadline.

### Approver

1. **Reviews** → filter **Awaiting you**.
2. Open the worksheet; correct values if needed.
3. **Approve and send to <next level>** / **Approve (final)**, or **Return to officer** with a
   reason.
4. Decide before the deadline.

### PMO

1. **Templates** → **New template** (or import columns from Excel).
2. **Groups** → **New group** (search, add new people, or upload a list).
3. **Requests** → **New Request** → choose how to start.
4. Fill in **Request details** (name, deadline, approval levels), columns, **Pre-fill method**,
   then tick **Recipients**.
5. **Launch request** → **Confirm & launch**.
6. Follow the request in **Submission Tracking**.
7. **Master Worksheet** → **Download**.

### Super admin

1. **Accounts** → **New account** → copy the setup link and send it.
2. "⋯" → **Activate account** for people already in the directory.
3. **PMO** switch to grant the PMO role.
4. "⋯" → **Reset link** for a forgotten password; **Disable account** to remove access.
