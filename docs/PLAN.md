# xSemble User Stories

**Phase 1 product backlog: Template → Fill → Approve → Download**

## Product overview

xSemble is an internal data-collation tool that simplifies and streamlines product data collation across PMG.

Phase 1 optimises the existing collation process. The PMO creates a request from a configurable template or from scratch and assigns Officers (PMCs) to fill it in. Officers complete the product data and submit it to their Approving Officer (AO). The AO approves it or returns it with remarks. The PMO monitors progress and exports all approved worksheets as one Master Worksheet.

In the longer term, the goal is to reduce repeated collation by keeping product information current, so the PMO can retrieve it when needed.

It is built with Next.js, Drizzle ORM, PostgreSQL and shadcn/ui. It runs on Docker Compose (app and Postgres containers), and is deployed on premises to Kubernetes (Nutanix), with the manifests in the infra repo: stateless app replicas with no file storage, and a CronJob that runs the deadline sweep. The header shows the app name **xSemble** with an orange logo of two sheets merging into one (the Lucide "combine" icon, also the favicon). Phase 1 sends no notifications: each inbox shows badges and counts in the app.

Use shadcn/ui components and patterns wherever possible, and keep custom components to a minimum. The worksheet grid (3.2) is the only custom component.

## Personas

- **PMO:** creates templates and launches collation requests, assigns Officers, monitors completion and downloads the consolidated approved data.
- **Officer (PMC):** completes assigned worksheets, submits them to the AO and addresses returned remarks.
- **Approving Officer (AO):** reviews submitted worksheets, adds remarks, and approves or returns each submission.
- **Super admin:** creates and manages accounts. This is a separate role from PMO.

Roles come from identity. PMO is a global flag on an account. Officer and AO roles come from request assignments, so one person can be both.

## Glossary

| Term                         | Meaning                                                                                                                                                                                                               |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Template                     | Reusable field structure (name, type, required flag, dropdown values, order)                                                                                                                                          |
| Collation request / exercise | A launched instance of a template with recipients and a deadline                                                                                                                                                      |
| Submission / worksheet       | One Officer's (PMC's) worksheet in a request: a single set of values, one per template field, after a locked PMC column with the Officer's name. The Officer sets its project and Approving Officer before submitting |
| Master Worksheet             | Consolidated view of all Approved and Auto-approved worksheets for a request, one line per Officer                                                                                                                    |
| Group                        | Saved, reusable set of Officers for assigning requests                                                                                                                                                                |
| PMG                          | The organisation across which product data is collated                                                                                                                                                                |

---

# Epic 1: Template Management

**Primary persona: PMO**

## 1.1 Choose how to create a template

> **As a PMO,** I want to choose whether to use an existing template as it is, copy one, or start from blank when I create a collation request, so that I can use the most efficient setup method for each collation exercise.

**Acceptance criteria**

- [x] Select **New Request** from the Collation Requests page.
- [x] Choose **Use existing template**, **Copy existing template** or **Start from blank**.
- [x] **Use existing template** goes to the launch page with the chosen template unchanged.
- [x] **Copy existing template** goes to the launch page with an editable copy of the chosen template.
- [x] **Start from blank** goes to the launch page with a new template to design, by hand or from an Excel file's headers.
- [x] All three happen on one launch page. A new or copied template is saved only when the request launches, so leaving the page saves nothing.
- [x] A template can also be created on its own from the template library. That flow is columns only: by hand, or from an Excel file's headers.

## 1.2 Create a template from blank

> **As a PMO,** I want to create a template from a blank workspace, so that I can design a new data structure without inheriting fields from an existing template.

**Acceptance criteria**

- [x] Enter a unique template name.
- [x] Start with an empty template workspace.
- [x] Add one or more fields.
- [x] Define the name or label for each field.
- [x] Select a field type: Text, Number, Currency, Date or Dropdown.
- [x] Configure field-specific settings, such as allowed values for Dropdown fields.
- [x] Mark each field as required or optional.
- [x] Reorder fields before saving.
- [x] Remove fields before saving.
- [x] Preview the template before saving.
- [x] Prevent saving when the template name is missing.
- [x] Prevent saving when there are no fields.
- [x] Save the template and display it in the template library.

## 1.3 Configure the input type for each field

> **As a PMO,** I want to configure the input type for each field in the template, so that Officers enter information in the appropriate format and the collected data is consistent.

**Acceptance criteria**

- [x] Configure each field independently.
- [x] Select an input type for each field: Text, Number, Currency, Date or Dropdown. There is no File Upload type: the app stores no files, only values (existing File Upload columns became Text columns holding the file name).
- [x] A Currency field holds an amount in Singapore dollars. Officers can type or paste `10`, `$10`, `S$1,234.50`, `SGD 5` or an accounting negative such as `(5.00)`. It is kept to the cent and shown as `$10.00` in the worksheet, the Master Worksheet and the downloaded file, where it stays a number.
- [x] For a Dropdown field, add, edit, reorder and remove the selectable options.
- [x] Mark each field as required or optional.
- [x] Preview how each configured field will appear to the Officer.
- [x] Start every worksheet with a built-in PMC column before the template's fields: the Officer's name, filled in and locked. It isn't a template field and can't be removed.
- [x] Prevent saving when a Dropdown field has no selectable options.
- [x] Retain the configured input type and settings when the template is saved, duplicated or used to launch a request.

## 1.4 Create a template from an existing template

> **As a PMO,** I want to start from an existing template, so that I can reuse a suitable structure and reduce repeated setup work.

**Acceptance criteria**

- [x] Search or browse the template library.
- [x] View the template name and a summary of its fields before selecting it.
- [x] Select one existing template as the starting point.
- [x] Create a separate editable copy without changing the original template.
- [x] Copy all existing fields, field types, required settings, allowed values and field order.
- [x] Enter or confirm a name for the new template.
- [x] Save the new template as a standalone template: it shows and keeps no link to the template it was copied from.
- [x] Add, edit, reorder or remove copied fields before saving.
- [x] Save the new template as a separate item in the template library.
- [x] Keep the source template unchanged after the new template is saved.

## 1.5 Edit a saved template

> **As a PMO,** I want to edit a saved template, so that it remains relevant for future collation requests.

**Acceptance criteria**

- [x] Open a template from the template library.
- [x] Edit the template name.
- [x] Add, remove and reorder fields.
- [x] Update field names, field types, required settings and allowed values.
- [x] Preview the updated template before saving.
- [x] Save changes for future requests.
- [x] Do not change worksheets in requests that were already launched using an earlier version of the template: a launched request keeps a frozen copy of the template.
- [x] Record the update in the audit history.

## 1.6 Duplicate a template

> **As a PMO,** I want to duplicate a template directly from the template library, so that I can quickly prepare a similar template.

**Acceptance criteria**

- [x] Select **Duplicate** for an existing template.
- [x] Create a separate copy containing all fields and settings from the original.
- [x] Generate a distinguishable default name for the copied template.
- [x] Allow the copied template name to be edited.
- [x] Allow copied fields to be edited before saving.
- [x] Save the copy as a separate template.
- [x] Keep the original template unchanged.

## 1.7 Delete a template

> **As a PMO,** I want to delete a template I no longer need, so that the template library stays relevant.

**Acceptance criteria**

- [x] Select **Delete** from a template's "⋯" menu on the Templates page, or from the template's own page.
- [x] Delete only after a confirmation that says how many requests were launched with it, and that this cannot be undone.
- [x] Keep every request launched with it unchanged: its worksheets and its frozen copy of the template (1.5).
- [x] Record the deletion in the audit history.

---

# Epic 2: Collation Request Management

**Primary persona: PMO**

## 2.1 Launch a collation request

> **As a PMO,** I want to launch a collation request from a saved template or immediately after creating a template, so that Officers can provide the requested information.

**Acceptance criteria**

- [x] Launch a request from the selected template's action menu, or from **New Request**.
- [x] Launch with a saved template as it is, an edited copy of one, or a new template, all on the launch page.
- [x] Do it on one page, in this order: **Request details** (the template, chosen or named, then the exercise name, description and deadline), the template's columns and preview, then the pre-fill with a preview of the worksheets, then the recipients.
- [x] Save a new or copied template together with the request in one step. If the launch is refused, no template is saved.
- [x] Check the page when the PMO clicks **Launch request**, and show its problems in a summary at the top and a message at each field. A new or copied template's name already used by another template (ignoring case) is one of them. The launch checks again, and a refusal about a field goes back to that field.
- [x] Preselect the chosen template for the request.
- [x] Default the exercise name to the template name.
- [x] Allow the exercise name to be edited.
- [x] Send the request to one group: choose the group (everyone in it is ticked), then untick anyone who should not receive the request. Only the PMO chooses the recipients; a pre-fill never changes them. **Edit group** next to **New group** opens the chosen group in the 2.11 dialog without leaving the page; ticks stay with the people still in it, and new members are ticked. The request records the group, and each recipient gets one worksheet. Each Officer chooses their worksheet's project and Approving Officer themselves (3.4).
- [x] Set the submission deadline as a calendar date that closes at 23:59 SGT, with "days from today" as an input shortcut.
- [x] Add more members of the request's own group after launch, before the deadline. New worksheets start as Draft with the same deadline. An Officer already in the request can't be added again.
- [x] Review the worksheet, request details and every assigned worksheet before launch.
- [x] Prevent launch when required request details or assignments are incomplete.
- [x] Launch the request and make it available to the assigned Officers.

## 2.2 Preview a collation request before launch

> **As a PMO,** I want to preview my collation request before launching it, so that I can verify the request details, worksheet fields and assignments before Officers receive it.

**Acceptance criteria**

- [x] Preview the worksheet from the Officer's perspective, always in view beneath the request details and the template's columns. A saved template's preview is read-only; a template being designed can be tried out in its preview, but nothing typed there is saved and nothing can be submitted.
- [x] See which fields are required or optional and any configured dropdown values.
- [x] Below the pre-fill, see every worksheet the launch would create as one row each (**Dataset preview**): its PMC (the Officer), pre-fill status and starting values, one column per field. Before any recipients are chosen it shows the pre-fill's own rows. The table is paged and searchable.
- [x] With no pre-fill, show each recipient's blank worksheet. With a pre-fill source, show its values and flag a source row for someone who isn't a recipient, or a recipient the source lacks.
- [x] Edit any part of the page before launching without losing anything else entered.
- [x] Prevent launch when required request details or assignments are incomplete, and clearly identify what must be corrected.
- [x] Launch the collation request when all required information is complete, after a confirmation.

## 2.3 Create a new group

> **As a PMO,** I want to create a new group while setting up a collation request, so that I can organise Officers and assign the request to the appropriate group.

**Acceptance criteria**

- [x] Select **+ New group** while launching a collation request (in the recipients card), or from the Groups page.
- [x] Enter a unique group name.
- [x] Add one or more Officers to the group.
- [x] Identify every person by a required email. Someone not yet in the people directory (the app's own people table) is created from the name and email given, and gets a people record straight away but no account until the super admin activates one (7.2).
- [x] List each Officer once in a group: the person search doesn't offer people already in it. A group holds no projects or Approving Officers: each Officer chooses those on their own worksheet (3.4).
- [x] Allow bulk upload from a spreadsheet with the columns Name, Email and Department, and report rows that break these rules, including a missing or invalid email or an Officer listed twice.
- [x] Prevent saving when the group name is blank or already exists.
- [x] Prevent saving when the group has no Officers.
- [x] Save the group and make it immediately available for selection in the current request.
- [x] Retain the group for use in future collation requests.
- [x] Allow the PMO to cancel without creating the group or changing the request.

## 2.4 View request progress on the cover page

> **As a PMO,** I want to view the overall progress of each collation request on the cover page, so that I can quickly identify requests that require attention.

- [x] View each collation request as a summary item on the cover page.
- [x] View progress as approved / total, with the submitted count beside it.
- [x] Show each request as In progress (until every submission is Approved or Auto-approved, then Completed) or Overdue (deadline passed with submissions still not approved).

## 2.5 Track submissions within a collation request

> **As a PMO,** I want to view submission tracking within an individual collation request, so that I can review each Officer's submission and follow up with the relevant Officer or Approving Officer.

**Acceptance criteria**

- [x] Open the submission tracking view from an individual collation request.
- [x] View each submission by Officer, project, department, Approving Officer, submission date and workflow status. The project and Approving Officer show as blank until the Officer sets them.
- [x] Filter submissions by workflow status.
- [x] Search for a submission by project or Officer.
- [x] Open a submission to see its worksheet, titled by the project (or the request, until the Officer names one) with the officer and due date beneath, plus the Approving Officer, when it was last submitted and when it was approved.

## 2.6 Generate fields from Excel column headers

> **As a PMO,** I want to upload an existing Excel file when creating a template or a collation request from blank, so that its column headers are automatically created as fields and I do not need to add each field individually.

**Acceptance criteria**

- [x] Select **Import columns from Excel** when creating a template, or when launching a request from blank (in **Request details**).
- [x] Upload a supported Excel file.
- [x] Treat the first column as the PMC (each Officer's name). It is never a field.
- [x] Read the other Excel column headers and automatically create a corresponding field for each header.
- [x] Allow the PMO to rename or exclude detected fields before confirming the field structure.
- [x] Suggest an appropriate field type for each detected column based on the imported values (for example Text or Number).
- [x] Suggest Currency for a column whose cells are formatted as Currency or Accounting in Excel, or whose values are written as money (`$4.50`), even when the file has headers only.
- [x] Suggest Dropdown for a column with an Excel dropdown (data validation list), with all its choices as the options: an inline list, cells on any sheet (hidden ones too) or a named range. Otherwise, suggest Dropdown for a small repeated set of values.
- [x] Allow the PMO to change each suggested field type and mark the field as required or optional. A column changed to Dropdown starts with its own distinct values as the options.
- [x] Identify blank, duplicate or unsupported column headers and require them to be resolved before continuing.
- [x] Display the imported fields in the same order as the Excel columns.

## 2.7 Import Excel data rows into the worksheet

> **As a PMO,** I want the data rows of an Excel file to pre-fill the worksheets of a collation request, so that I can reuse available data without entering each record manually.

**Acceptance criteria**

- [x] Pre-fill belongs to the request, not the template. A template holds columns only.
- [x] When launching from blank, import the rows together with the headers, under the detected fields.
- [x] Choose the pre-fill in one place, in the pre-fill card of the launch page, above the recipients: **Pre-fill from** blank worksheets, an Excel file (**Upload Excel**), or an earlier request (2.10). Rows imported with a new template's columns arrive there already chosen. Switching away and back keeps the file. The headers must match the template's field names exactly (ignoring case and spacing), in any order.
- [x] The first column is the PMC and names the Officer whose worksheet each row pre-fills.
- [x] Preserve blank cells as blank values rather than dropping the row.
- [x] Skip completely blank Excel rows.
- [x] Reject a file with any problem as a whole, listing every problem: no matching headers, a row with no PMC, a value that doesn't suit its field, or an Officer on more than one row.
- [x] Warn about headers that match no field and fields with no column, without rejecting the file.
- [x] Require the ticked recipients to be exactly the file's Officers; the PMO makes them match. An Officer is identified by their name, ignoring case and spacing, so two recipients with the same name can't be pre-filled. Otherwise list who is missing or extra, and disable Launch. The server checks this again.
- [x] Store nothing until the request launches. Cancelling or leaving the page discards the file.

## 2.8 View the combined request in a Master Worksheet

> **As a PMO,** I want to view all approved worksheets in one combined sheet, one line per Officer, so that I can review the consolidated data across the collation request.

**Acceptance criteria**

- [x] Open the Master Worksheet from a request.
- [x] Include only Approved or Auto-approved worksheets, one line each.
- [x] Show the PMC (the Officer), then the project, then all fields from the selected template.

## 2.9 Download the Master Worksheet

> **As a PMO,** I want to download the Master Worksheet, so that I can use the consolidated approved data for reporting and downstream analysis.

**Acceptance criteria**

- [x] Select **Download** from the Master Worksheet.
- [x] Download every line currently included in the Master Worksheet.
- [x] Preserve the worksheet field names and column order in the downloaded file.
- [x] Keep Number and Currency values as numbers, with Currency columns formatted as dollars.
- [x] Generate the downloaded file in Excel format.
- [x] Name the file `<request>_<yyyymmdd>.xlsx`.

## 2.10 Pre-fill a request from an earlier request

> **As a PMO,** I want to pre-fill a new collation request with the approved data from a previous request, so that Officers update their existing answers instead of re-entering them and I don't have to download and re-import the Master Worksheet.

**Acceptance criteria**

- [x] Choose **Pre-fill from** an earlier request when launching with a saved template or an edited copy of one, as an alternative to an Excel file. A copy offers the earlier requests on the template it was copied from, and its edits apply live. A template made from blank has none.
- [x] List the earlier requests that used that template.
- [x] Leave the group and ticks as the PMO chose them. Require the ticked recipients to be exactly the earlier request's Officers. Otherwise list who is missing or extra, and disable Launch. The server checks this again.
- [x] Copy each Officer's approved values into their new worksheet, matching fields by name (ignoring case and spacing), as Excel headers are. Convert a value to the new field's type when it fits, and drop it when it doesn't. Drop a Dropdown value that is no longer an option.
- [x] Preview which worksheets will be pre-filled before launching.
- [x] Create the copied values as an ordinary Draft worksheet that the Officer can edit. Nothing is auto-approved.
- [x] Record the source request in the audit history.

## 2.11 Manage groups

> **As a PMO,** I want to edit or delete a saved group, so that it stays current as people and approvers change without my rebuilding it.

**Acceptance criteria**

- [x] Select **Edit** or **Delete** from a group's "⋯" menu on the Groups page.
- [x] Edit in the same dialog as creating a group, starting from the group's saved name and members.
- [x] Edit the chosen group from the launch page too (2.1), in the same dialog. The dialog says changes are saved to the group and apply to every later request.
- [x] Rename the group, keeping the group name unique.
- [x] Add and remove members, under the rules in 2.3.
- [x] Save nothing when any rule is broken, and say which.
- [x] Do not change requests already launched. Their worksheets keep their own Officer, project and Approving Officer.
- [x] Delete only after a confirmation that says launched requests keep their worksheets but can no longer add officers from the group.
- [x] Record every edit and deletion in the audit history.

## 2.12 Delete a collation request

> **As a PMO,** I want to delete a collation request, so that requests launched by mistake or no longer needed don't clutter the cover page or the officers' inboxes.

**Acceptance criteria**

- [x] Select **Delete** from a request's "⋯" menu on the Collation Requests page, or from the request's own page.
- [x] Delete only after a confirmation that says how many worksheets go with it, including any approved ones, and that this can't be undone.
- [x] Delete the request with its worksheets and their remarks. Officers and Approving Officers no longer see it.
- [x] Keep the template the request used.
- [x] Record the deletion in the audit history.

---

# Epic 3: Officer Submission

**Primary persona: Officer (PMC)**

## 3.1 View assigned requests

> **As an Officer (PMC),** I want to view my assigned requests in one inbox, so that I can prioritise and manage my work.

**Acceptance criteria**

- [x] View requests assigned to me.
- [x] See request name, template, project, department, deadline and status. The project shows "Not set yet" until I name it.
- [x] Search requests and filter by Returned, Overdue and Due this week.
- [x] Show badges and counts of work waiting. There are no email or push notifications.
- [x] Sort requests by deadline urgency, latest deadline, oldest submitted or request name.

## 3.2 Complete a worksheet

> **As an Officer (PMC),** I want to enter and maintain data in the assigned worksheet, so that I can provide the information requested by the PMO.

**Acceptance criteria**

- [x] Open an assigned worksheet.
- [x] Enter one set of values, one value for each template-defined field, after the locked PMC column that shows my name. A worksheet is a single record, so each measurement is its own field.
- [x] Edit it in the worksheet grid: the template's fields as columns over one fixed row, with Excel-style column letters, Tab to move between cells, and pasting a row of cells copied from Excel. It is a thin layer on the shadcn Table, with no third-party grid library.
- [x] Validate required fields before submission.
- [x] Retain work as a draft before submission.

## 3.3 Add remarks to a worksheet

> **As an Officer (PMC),** I want to add remarks to my worksheet, so that I can provide additional context or explanation to my Approving Officer.

**Acceptance criteria**

- [x] Open the remarks or discussion panel from the collation request.
- [x] Enter and save a remark while the worksheet is in Draft or Returned status.
- [x] Display each remark with the author and timestamp.
- [x] Allow the Officer to edit or delete their own remark before submission.
- [x] Retain saved remarks when the Officer saves the worksheet as a draft.
- [x] Make the Officer's remarks visible to the assigned Approving Officer after submission.
- [x] Retain the remark history when a worksheet is returned and resubmitted.
- [x] Keep remarks a private thread between the Officer and their Approving Officer. The PMO cannot see them, including from the request's worksheet view.

## 3.4 Submit a worksheet

> **As an Officer (PMC),** I want to submit my completed worksheet to my Approving Officer, so that the information can be reviewed and approved.

**Acceptance criteria**

- [x] Prevent submission when required fields are incomplete.
- [x] Submit the worksheet as one submission.
- [x] Change the workflow status to Submitted.
- [x] Enter the worksheet's project and choose its Approving Officer: anyone with an active account other than the Officer. Both are saved with the draft and required to submit.
- [x] Route the submission to the chosen Approving Officer. Once the worksheet is first submitted the Approving Officer is fixed, so a returned worksheet goes back to them.

## 3.5 Review Approving Officer remarks

> **As an Officer (PMC),** I want to review remarks from my Approving Officer, so that I can understand the feedback and identify what needs to be corrected.

**Acceptance criteria**

- [x] Clearly indicate when a new Approving Officer remark is available.
- [x] Open the remarks or discussion panel from the returned submission.
- [x] View each remark with the author and timestamp.
- [x] View the complete remark history in chronological order.
- [x] Keep the Approving Officer remarks visible while reviewing the returned worksheet.

## 3.6 Correct and resubmit a returned worksheet

> **As an Officer (PMC),** I want to correct my returned worksheet and resubmit it, so that the issues raised by my Approving Officer can be resolved and approval can proceed.

**Acceptance criteria**

- [x] Clearly identify the submission as Returned.
- [x] View remarks in the discussion panel.
- [x] Edit the returned worksheet.
- [x] Resubmit the revised worksheet to the same Approving Officer.
- [x] Change the workflow status to Resubmitted.

---

# Epic 4: Review and Approval

**Primary persona: Approving Officer**

## 4.1 View submissions awaiting review

> **As an Approving Officer,** I want to view submissions assigned to me for review, so that I can manage my approval workload.

**Acceptance criteria**

- [x] View submissions awaiting my decision.
- [x] See the Officer and relevant request details.
- [x] See submission status and applicable deadline information.
- [x] Open a submission directly from the review list.
- [x] Land on the review list after signing in whenever there are worksheets to approve, even with worksheets of my own, and see Reviews before Worksheets in the header.

## 4.2 Review an Officer submission

> **As an Approving Officer,** I want to review the submitted worksheet and its values, so that I can verify the information before deciding.

**Acceptance criteria**

- [x] Open the submitted worksheet in read-only review mode. The AO does not edit; any correction goes back to the Officer via Return (4.3).
- [x] Review every template-defined field.

## 4.3 Return a submission with remarks

> **As an Approving Officer,** I want to return a submission and explain what must be corrected, so that the Officer can revise the information.

**Acceptance criteria**

- [x] Return the submission to the Officer, giving the reason in the Return dialog. The reason is required and is posted to the remarks thread.
- [x] Change the workflow status to Returned.
- [x] Make the remark visible to the Officer.

## 4.4 Approve a submission

> **As an Approving Officer,** I want to approve an acceptable submission, so that it can be included in the PMO's consolidated reporting.

**Acceptance criteria**

- [x] Approve the complete submission after a plain confirmation. It asks for no remark: anything else to say goes in the remarks panel.
- [x] Change the workflow status to Approved.
- [x] Make the approved worksheet available in the Master Worksheet.
- [x] Update PMO progress and submission status.

---

# Epic 5: Deadline Automation

**Primary persona: System / PMO**

## 5.1 Auto-approve after the deadline

> **As a PMO,** I want submitted items that remain undecided after the deadline to be automatically approved, so that the collation exercise can progress without an outstanding AO decision.

**Acceptance criteria**

- [x] Auto-approve submissions that are awaiting an AO decision (Submitted or Resubmitted) when the request deadline passes.
- [x] Auto-approve Draft and Returned worksheets that have any values filled in, as filled, keeping blank cells.
- [x] Mark Drafts with no values as Not submitted and exclude them from the Master Worksheet.
- [x] Lock worksheets after the deadline. The deadline is a calendar date that closes at 23:59 SGT.
- [x] Lock at the deadline itself, whenever the sweep runs: every save, submit, decision and remark checks the deadline. The status changes on the sweep's next run: on Kubernetes, the `xsemble-deadlines` CronJob runs `npm run jobs:deadlines` every five minutes (Singapore time); locally and in Docker Compose, the app runs it every minute (`DEADLINE_SWEEP_INTERVAL_SECONDS`).
- [x] Record the status as Auto-approved, distinct from Approved by AO.
- [x] Include Auto-approved worksheets in the Master Worksheet.

---

# Phase 2 enhancements

_Built as part of Phase 1._

## 6.1 Import worksheet data

> **As an Officer (PMC),** I want to import worksheet data from Excel, so that I can reduce repetitive manual entry if I already have the data collated previously.

**Acceptance criteria**

- [x] Select **Import Excel** from the worksheet toolbar.
- [x] Match columns to the template fields by header name, ignoring case and spacing.
- [x] Coerce and type-check values like typed or pasted cells. Skip and report a row with an invalid value, and drop blank rows.
- [x] Fill the worksheet as a draft from the first valid imported row, and report any further rows in the file.
- [x] Review and edit imported data before submission. Required fields are still enforced on submit.

---

# Epic 7: Accounts, Sign-in and Audit

**Primary persona: Super admin**

## 7.1 Sign in

> **As a user,** I want to sign in with my email and password, so that I see only the screens and data my role allows.

**Acceptance criteria**

- [x] Sign in with the email held in the people directory and a password. The super admin is a person too, with their own email.
- [x] One account per person. The PMO flag, and any Officer or AO assignments, decide what the account sees.
- [x] Hash passwords with argon2id, with a minimum length of 12.
- [x] Rate-limit logins per client IP, and lock the account after repeated failures. The client IP is the `X-Forwarded-For` entry added by the app's own proxies (`TRUSTED_PROXY_COUNT`), never one the client can forge.
- [x] Give the same reply for an unknown email, a wrong password, and a locked or disabled account ("The email or password is not correct. Check them and try again."), so the reply never reveals whether an account exists.
- [x] Keep the email after a refused sign-in, never the password.
- [x] Keep sessions on the server, in httpOnly cookies, for 12 hours.
- [x] Signing in replaces any session the browser already had. Setting a password from a setup link signs that browser out, and changing a password signs out every other session.

## 7.2 Manage accounts

> **As the super admin,** I want to create, disable and reset accounts and grant the PMO flag, so that only the right people can use the tool.

**Acceptance criteria**

- [x] Create one super admin on first boot from environment variables. Nothing is hardcoded.
- [x] Do not force a password change at the super admin's first login, and exempt that password from the 12-character minimum, so local testing can use a short password. The super admin signs in with `SUPER_ADMIN_EMAIL` (`superadmin@example.gov.sg` in `.env.sample`) and `SUPER_ADMIN_PASSWORD`. Use real values anywhere beyond a developer machine.
- [x] Let only the super admin create, disable and reset accounts, and grant or remove the PMO flag.
- [x] Give a new account or a password reset a one-time setup link that expires in 72 hours. The admin passes the link on, since there is no email in Phase 1. No passwords are generated or shared.
- [x] Activate an account for a person who came from a group upload, who has a people record but no account until then.

## 7.3 Recover the super admin password

> **As the super admin,** I want a command that resets my password, so that losing it doesn't lock everyone out.

**Acceptance criteria**

- [x] Run a CLI command that prints a one-time reset link for the super admin.

## 7.4 View the audit history

> **As a PMO or the super admin,** I want to see who did what and when, so that every change can be traced.

**Acceptance criteria**

- [x] Record template edits, request launch, submit, return, resubmit, approve and auto-approve.
- [x] Record account events: creation, activation, disabling, password resets and PMO flag changes.
- [x] Show who did it and when, filterable and paged.

## 7.5 Understand and recover from errors

> **As any user,** I want every error to say what happened and what to do next, so that I can fix it or get help without guessing.

**Acceptance criteria**

- [x] Word every error message to the SGDS writing guide: what happened, then what to do; plain language, no blame; full sentences without contractions or "please". Every message lives once in the error catalog, and tests check the wording.
- [x] Show a form's errors beside each field, linked to its input, with a summary at the top whose items go to the field, and move focus to the first problem (DSS WU-10, WU-11).
- [x] Check a spreadsheet's type and size before uploading it, and say what to upload instead (DSS WU-12).
- [x] When a worksheet or template changed in another tab or by someone else, keep the message on screen with a Reload button. When the deadline passed or the item was deleted, refresh the page to show where things are now.
- [x] When something unexpected fails, or the app cannot be reached, keep the message on screen until it is closed and show a reference that support can match to the server log. Never show internal error details.
- [x] Show a page-level error, not-found or no-access page inside the app with the header still there, and a Try again button that reloads the failed part of the page.
- [x] Show dates as "1 January 2026" and times as "3:30pm" (SGDS).

---

# Workflow status model

| Status        | Primary owner     | Meaning                                                                       |
| ------------- | ----------------- | ----------------------------------------------------------------------------- |
| Draft         | Officer           | Worksheet is still being prepared.                                            |
| Submitted     | Approving Officer | Officer has submitted the worksheet for review.                               |
| Returned      | Officer           | AO has returned the worksheet with remarks.                                   |
| Resubmitted   | Approving Officer | Officer has corrected and resubmitted the worksheet.                          |
| Approved      | PMO / System      | AO has approved the submission; the worksheet is available for consolidation. |
| Auto-approved | PMO / System      | System approved an eligible undecided submission after the deadline.          |
| Not submitted | PMO / System      | Deadline passed with no values; excluded from the Master Worksheet.           |

Submitted and Resubmitted both display as "Awaiting review", with a "Resubmitted" tag on the second. These are the stored statuses, plus Not submitted.
