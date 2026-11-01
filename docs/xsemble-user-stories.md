# xSemble User Stories

**Phase 1 product backlog: Template → Fill → Approve → Download**

## Product overview

xSemble is an internal data-collation tool that simplifies and streamlines product data collation across PMG.

Phase 1 optimises the existing collation process. The PMO creates a request from a configurable template or from scratch and assigns Officers (PMCs) to fill it in. Officers complete the product data and submit it to their Approving Officer (AO). The AO approves it or returns it with remarks. The PMO monitors progress and exports all approved worksheets as one Master Worksheet.

In the longer term, the goal is to reduce repeated collation by keeping product information current, so the PMO can retrieve it when needed.

It is built with Next.js, Drizzle ORM, PostgreSQL and shadcn/ui, and runs on Docker Compose (app and Postgres containers), structured so it can move to Kubernetes later. The header shows the app name **xSemble** with an orange logo of two sheets merging into one (the Lucide "combine" icon, also the favicon). Phase 1 sends no notifications: each inbox shows badges and counts in the app.

Use shadcn/ui components and patterns wherever possible, and keep custom components to a minimum. The worksheet grid (3.2) is the only custom component.

## Personas

- **PMO:** creates templates and launches collation requests, assigns Officers, monitors completion and downloads the consolidated approved data.
- **Officer (PMC):** completes assigned worksheets, submits them to the AO and addresses returned remarks.
- **Approving Officer (AO):** reviews submitted worksheets, adds remarks, and approves or returns each submission.
- **Super admin:** creates and manages accounts. This is a separate role from PMO.

Roles come from identity. PMO is a global flag on an account. Officer and AO roles come from request assignments, so one person can be both.

## Glossary

| Term                         | Meaning                                                                          |
| ---------------------------- | -------------------------------------------------------------------------------- |
| Template                     | Reusable field structure (name, type, required flag, dropdown values, order)     |
| Collation request / exercise | A launched instance of a template with recipients and a deadline                 |
| Submission / worksheet       | One Officer's (PMC's) worksheet in a request: a single set of values, one per template field, after a locked PMC column with the Officer's name. The Officer sets its project and Approving Officer before submitting |
| Master Worksheet             | Consolidated view of all Approved and Auto-approved worksheets for a request, one line per Officer |
| Group                        | Saved, reusable set of Officers for assigning requests                           |
| PMG                          | The organisation across which product data is collated                           |

---

# Epic 1: Template Management

**Primary persona: PMO**

## 1.1 Choose how to create a template

> **As a PMO,** I want to choose whether to use an existing template as it is, copy one, or start from blank when I create a collation request, so that I can use the most efficient setup method for each collation exercise.

**Acceptance criteria**

- [ ] Select **New Request** from the Collation Requests page.
- [ ] Choose **Use existing template**, **Copy existing template** or **Start from blank**.
- [ ] **Use existing template** goes to the launch page with the chosen template unchanged.
- [ ] **Copy existing template** goes to the launch page with an editable copy of the chosen template.
- [ ] **Start from blank** goes to the launch page with a new template to design, by hand or from an Excel file's headers.
- [ ] All three happen on one launch page. A new or copied template is saved only when the request launches, so leaving the page saves nothing.
- [ ] A template can also be created on its own from the template library. That flow is columns only: by hand, or from an Excel file's headers.

## 1.2 Create a template from blank

> **As a PMO,** I want to create a template from a blank workspace, so that I can design a new data structure without inheriting fields from an existing template.

**Acceptance criteria**

- [ ] Enter a unique template name.
- [ ] Start with an empty template workspace.
- [ ] Add one or more fields.
- [ ] Define the name or label for each field.
- [ ] Select a field type: Text, Number, Date, Dropdown or File Upload.
- [ ] Configure field-specific settings, such as allowed values for Dropdown fields.
- [ ] Mark each field as required or optional.
- [ ] Reorder fields before saving.
- [ ] Remove fields before saving.
- [ ] Preview the template before saving.
- [ ] Prevent saving when the template name is missing.
- [ ] Prevent saving when there are no fields.
- [ ] Save the template and display it in the template library.

## 1.3 Configure the input type for each field

> **As a PMO,** I want to configure the input type for each field in the template, so that Officers enter information in the appropriate format and the collected data is consistent.

**Acceptance criteria**

- [ ] Configure each field independently.
- [ ] Select an input type for each field: Text, Number, Date, Dropdown or File Upload.
- [ ] For a Dropdown field, add, edit, reorder and remove the selectable options.
- [ ] Mark each field as required or optional.
- [ ] Preview how each configured field will appear to the Officer.
- [ ] Start every worksheet with a built-in PMC column before the template's fields: the Officer's name, filled in and locked. It isn't a template field and can't be removed.
- [ ] Prevent saving when a Dropdown field has no selectable options.
- [ ] Retain the configured input type and settings when the template is saved, duplicated or used to launch a request.
- [ ] A File Upload field stores each file on the server's local disk or volume, up to about 10 MB per file.

## 1.4 Create a template from an existing template

> **As a PMO,** I want to start from an existing template, so that I can reuse a suitable structure and reduce repeated setup work.

**Acceptance criteria**

- [ ] Search or browse the template library.
- [ ] View the template name and a summary of its fields before selecting it.
- [ ] Select one existing template as the starting point.
- [ ] Create a separate editable copy without changing the original template.
- [ ] Copy all existing fields, field types, required settings, allowed values and field order.
- [ ] Enter or confirm a name for the new template.
- [ ] Clearly indicate that the new template is based on an existing template.
- [ ] Add, edit, reorder or remove copied fields before saving.
- [ ] Save the new template as a separate item in the template library.
- [ ] Keep the source template unchanged after the new template is saved.

## 1.5 Edit a saved template

> **As a PMO,** I want to edit a saved template, so that it remains relevant for future collation requests.

**Acceptance criteria**

- [ ] Open a template from the template library.
- [ ] Edit the template name.
- [ ] Add, remove and reorder fields.
- [ ] Update field names, field types, required settings and allowed values.
- [ ] Preview the updated template before saving.
- [ ] Save changes for future requests.
- [ ] Do not change worksheets in requests that were already launched using an earlier version of the template: a launched request keeps a frozen copy of the template.
- [ ] Record the update in the audit history.

## 1.6 Duplicate a template

> **As a PMO,** I want to duplicate a template directly from the template library, so that I can quickly prepare a similar template.

**Acceptance criteria**

- [ ] Select **Duplicate** for an existing template.
- [ ] Create a separate copy containing all fields and settings from the original.
- [ ] Generate a distinguishable default name for the copied template.
- [ ] Allow the copied template name to be edited.
- [ ] Allow copied fields to be edited before saving.
- [ ] Save the copy as a separate template.
- [ ] Keep the original template unchanged.

---

# Epic 2: Collation Request Management

**Primary persona: PMO**

## 2.1 Launch a collation request

> **As a PMO,** I want to launch a collation request from a saved template or immediately after creating a template, so that Officers can provide the requested information.

**Acceptance criteria**

- [ ] Launch a request from the selected template's action menu, or from **New Request**.
- [ ] Launch with a saved template as it is, an edited copy of one, or a new template, all on the launch page.
- [ ] Do it in two steps: first the template and request details, then the recipients and pre-fill. Moving between the steps loses nothing.
- [ ] Save a new or copied template together with the request in one step. If the launch is refused, no template is saved.
- [ ] Preselect the chosen template for the request.
- [ ] Default the exercise name to the template name.
- [ ] Allow the exercise name to be edited.
- [ ] Send the request to one group: choose the group, then tick the members of it who receive the request. The request records the group, and each recipient gets one worksheet. Each Officer chooses their worksheet's project and Approving Officer themselves (3.4).
- [ ] Set the submission deadline as a calendar date that closes at 23:59 SGT, with "days from today" as an input shortcut.
- [ ] Add more members of the request's own group after launch, before the deadline. New worksheets start as Draft with the same deadline. An Officer already in the request can't be added again.
- [ ] Review the worksheet, request details and every assigned worksheet before launch.
- [ ] Prevent launch when required request details or assignments are incomplete.
- [ ] Launch the request and make it available to the assigned Officers.

## 2.2 Preview a collation request before launch

> **As a PMO,** I want to preview my collation request before launching it, so that I can verify the request details, worksheet fields and assignments before Officers receive it.

**Acceptance criteria**

- [ ] Preview the worksheet from the Officer's perspective on the first step, always in view beneath the template's columns and beside the request name, description and submission deadline, without being able to enter or submit data.
- [ ] See which fields are required or optional and any configured dropdown values.
- [ ] On the second step, see every worksheet the launch would create as one row each: its PMC (the Officer), pre-fill status and starting values, one column per field. The table is paged and searchable.
- [ ] With no pre-fill, show each recipient's blank worksheet. With a pre-fill source, show its values and flag a source row for someone who isn't a recipient, or a recipient the source lacks.
- [ ] Go back to the first step to edit any details without losing previously entered information.
- [ ] Prevent launch when required request details or assignments are incomplete, and clearly identify what must be corrected.
- [ ] Launch the collation request from the second step when all required information is complete, after a confirmation.

## 2.3 Create a new group

> **As a PMO,** I want to create a new group while setting up a collation request, so that I can organise Officers and assign the request to the appropriate group.

**Acceptance criteria**

- [ ] Select **+ New group** while creating or editing a collation request.
- [ ] Enter a unique group name.
- [ ] Add one or more Officers to the group.
- [ ] Identify every person by a required email. Someone not yet in the people directory (the app's own people table) is created from the name and email given, and gets a people record straight away but no account until the super admin activates one (7.2).
- [ ] List each Officer once in a group. A group holds no projects or Approving Officers: each Officer chooses those on their own worksheet (3.4).
- [ ] Allow bulk upload from a spreadsheet with the columns Name, Email and Department, and report rows that break these rules, including a missing or invalid email or an Officer listed twice.
- [ ] Prevent saving when the group name is blank or already exists.
- [ ] Prevent saving when the group has no Officers.
- [ ] Save the group and make it immediately available for selection in the current request.
- [ ] Retain the group for use in future collation requests.
- [ ] Allow the PMO to cancel without creating the group or changing the request.

## 2.4 View request progress on the cover page

> **As a PMO,** I want to view the overall progress of each collation request on the cover page, so that I can quickly identify requests that require attention.

**Acceptance criteria**

- [ ] View each collation request as a summary item on the cover page.
- [ ] View progress as approved / total, with the submitted count beside it.
- [ ] Show each request as In progress (until every submission is Approved or Auto-approved, then Completed) or Overdue (deadline passed with submissions still not approved).

## 2.5 Track submissions within a collation request

> **As a PMO,** I want to view submission tracking within an individual collation request, so that I can review each Officer's submission and follow up with the relevant Officer or Approving Officer.

**Acceptance criteria**

- [ ] Open the submission tracking view from an individual collation request.
- [ ] View each submission by Officer, project, department, Approving Officer, submission date and workflow status. The project and Approving Officer show as blank until the Officer sets them.
- [ ] Filter submissions by workflow status.
- [ ] Search for a submission by project or Officer.
- [ ] Open a submission to see its worksheet, titled by the project (or the request, until the Officer names one) with the officer and due date beneath, plus the Approving Officer, when it was last submitted and when it was approved.

## 2.6 Generate fields from Excel column headers

> **As a PMO,** I want to upload an existing Excel file when creating a template or a collation request from blank, so that its column headers are automatically created as fields and I do not need to add each field individually.

**Acceptance criteria**

- [ ] Select **Import Excel** when creating a template, or when launching a request from blank.
- [ ] Upload a supported Excel file.
- [ ] Treat the first column as the PMC (each Officer's name). It is never a field.
- [ ] Read the other Excel column headers and automatically create a corresponding field for each header.
- [ ] Allow the PMO to rename or exclude detected fields before confirming the field structure.
- [ ] Suggest an appropriate field type for each detected column based on the imported values (for example Text or Number).
- [ ] Allow the PMO to change each suggested field type and mark the field as required or optional.
- [ ] Identify blank, duplicate or unsupported column headers and require them to be resolved before continuing.
- [ ] Display the imported fields in the same order as the Excel columns.

## 2.7 Import Excel data rows into the worksheet

> **As a PMO,** I want the data rows of an Excel file to pre-fill the worksheets of a collation request, so that I can reuse available data without entering each record manually.

**Acceptance criteria**

- [ ] Pre-fill belongs to the request, not the template. A template holds columns only.
- [ ] When launching from blank, import the rows together with the headers, under the detected fields.
- [ ] When launching with an existing or copied template, **Upload Excel** on the first step of the launch page, once the template's columns are settled. The headers must match the template's field names exactly (ignoring case and spacing), in any order.
- [ ] The first column is the PMC and names the Officer whose worksheet each row pre-fills.
- [ ] Preserve blank cells as blank values rather than dropping the row.
- [ ] Skip completely blank Excel rows.
- [ ] Reject a file with any problem as a whole, listing every problem: no matching headers, a row with no PMC, a value that doesn't suit its field, or an Officer on more than one row.
- [ ] Warn about headers that match no field and fields with no column, without rejecting the file.
- [ ] Require the selected recipients to be exactly the file's Officers. An Officer is identified by their name, ignoring case and spacing, so two recipients with the same name can't be pre-filled. Otherwise warn that a group must be created first, and disable Preview and Launch.
- [ ] Store nothing until the request launches. Cancelling or leaving the page discards the file.

## 2.8 View the combined request in a Master Worksheet

> **As a PMO,** I want to view all approved worksheets in one combined sheet, one line per Officer, so that I can review the consolidated data across the collation request.

**Acceptance criteria**

- [ ] Open the Master Worksheet from a request.
- [ ] Include only Approved or Auto-approved worksheets, one line each.
- [ ] Show the PMC (the Officer), then the project, then all fields from the selected template.
- [ ] A File Upload cell shows the file name with a link.

## 2.9 Download the Master Worksheet

> **As a PMO,** I want to download the Master Worksheet, so that I can use the consolidated approved data for reporting and downstream analysis.

**Acceptance criteria**

- [ ] Select **Download** from the Master Worksheet.
- [ ] Download every line currently included in the Master Worksheet.
- [ ] Preserve the worksheet field names and column order in the downloaded file.
- [ ] Generate the downloaded file in Excel format.
- [ ] Name the file `<request>_<yyyymmdd>.xlsx`.

## 2.10 Pre-fill a request from an earlier request

> **As a PMO,** I want to pre-fill a new collation request with the approved data from a previous request, so that Officers update their existing answers instead of re-entering them and I don't have to download and re-import the Master Worksheet.

**Acceptance criteria**

- [ ] Choose **Pre-fill from** an earlier request when launching with a saved template or an edited copy of one, as an alternative to an Excel file. A copy offers the earlier requests on the template it was copied from, and its edits apply live. A template made from blank has none.
- [ ] List the earlier requests that used that template.
- [ ] Select that request's group and its Officers when it is chosen, if the group still exists.
- [ ] Require the selected recipients to be exactly the earlier request's Officers. Otherwise warn that a group must be created first, and disable Preview and Launch.
- [ ] Copy each Officer's approved values into their new worksheet, matching fields by name (ignoring case and spacing), as Excel headers are. Convert a value to the new field's type when it fits, and drop it when it doesn't. Do not copy File Upload fields, and drop a Dropdown value that is no longer an option.
- [ ] Preview which worksheets will be pre-filled before launching.
- [ ] Create the copied values as an ordinary Draft worksheet that the Officer can edit. Nothing is auto-approved.
- [ ] Record the source request in the audit history.

## 2.11 Manage groups

> **As a PMO,** I want to edit or delete a saved group, so that it stays current as people and approvers change without my rebuilding it.

**Acceptance criteria**

- [ ] Select **Edit** or **Delete** from a group's "⋯" menu on the Groups page.
- [ ] Edit in the same dialog as creating a group, starting from the group's saved name and members.
- [ ] Rename the group, keeping the group name unique.
- [ ] Add and remove members, under the rules in 2.3.
- [ ] Save nothing when any rule is broken, and say which.
- [ ] Do not change requests already launched. Their worksheets keep their own Officer, project and Approving Officer.
- [ ] Delete only after a confirmation that says launched requests keep their worksheets but can no longer add officers from the group.
- [ ] Record every edit and deletion in the audit history.

## 2.12 Delete a collation request

> **As a PMO,** I want to delete a collation request, so that requests launched by mistake or no longer needed don't clutter the cover page or the officers' inboxes.

**Acceptance criteria**

- [ ] Select **Delete** from a request's "⋯" menu on the Collation Requests page, or from the request's own page.
- [ ] Delete only after a confirmation that says how many worksheets go with it, including any approved ones, and that this can't be undone.
- [ ] Delete the request with its worksheets, their remarks and their uploaded files. Officers and Approving Officers no longer see it.
- [ ] Keep the template the request used.
- [ ] Record the deletion in the audit history.

---

# Epic 3: Officer Submission

**Primary persona: Officer (PMC)**

## 3.1 View assigned requests

> **As an Officer (PMC),** I want to view my assigned requests in one inbox, so that I can prioritise and manage my work.

**Acceptance criteria**

- [ ] View requests assigned to me.
- [ ] See request name, project, department, row count, deadline and status.
- [ ] Search requests and filter by Returned, Overdue and Due this week.
- [ ] Show badges and counts of work waiting. There are no email or push notifications.
- [ ] Sort requests by deadline urgency, latest deadline, oldest submitted or request name.

## 3.2 Complete a worksheet

> **As an Officer (PMC),** I want to enter and maintain data in the assigned worksheet, so that I can provide the information requested by the PMO.

**Acceptance criteria**

- [ ] Open an assigned worksheet.
- [ ] Enter one set of values, one value for each template-defined field, after the locked PMC column that shows my name. A worksheet is a single record, so each measurement is its own field.
- [ ] Edit it in the worksheet grid: the template's fields as columns over one fixed row, with Excel-style column letters, Tab to move between cells, and pasting a row of cells copied from Excel. It is a thin layer on the shadcn Table, with no third-party grid library.
- [ ] Validate required fields before submission.
- [ ] Retain work as a draft before submission.

## 3.3 Add remarks to a worksheet

> **As an Officer (PMC),** I want to add remarks to my worksheet, so that I can provide additional context or explanation to my Approving Officer.

**Acceptance criteria**

- [ ] Open the remarks or discussion panel from the collation request.
- [ ] Enter and save a remark while the worksheet is in Draft or Returned status.
- [ ] Display each remark with the author and timestamp.
- [ ] Allow the Officer to edit or delete their own remark before submission.
- [ ] Retain saved remarks when the Officer saves the worksheet as a draft.
- [ ] Make the Officer's remarks visible to the assigned Approving Officer after submission.
- [ ] Retain the remark history when a worksheet is returned and resubmitted.

## 3.4 Submit a worksheet

> **As an Officer (PMC),** I want to submit my completed worksheet to my Approving Officer, so that the information can be reviewed and approved.

**Acceptance criteria**

- [ ] Prevent submission when required fields are incomplete.
- [ ] Submit the worksheet as one submission.
- [ ] Change the workflow status to Submitted.
- [ ] Enter the worksheet's project and choose its Approving Officer: anyone with an active account other than the Officer. Both are saved with the draft and required to submit.
- [ ] Route the submission to the chosen Approving Officer. Once the worksheet is first submitted the Approving Officer is fixed, so a returned worksheet goes back to them.

## 3.5 Review Approving Officer remarks

> **As an Officer (PMC),** I want to review remarks from my Approving Officer, so that I can understand the feedback and identify what needs to be corrected.

**Acceptance criteria**

- [ ] Clearly indicate when a new Approving Officer remark is available.
- [ ] Open the remarks or discussion panel from the returned submission.
- [ ] View each remark with the author and timestamp.
- [ ] View the complete remark history in chronological order.
- [ ] Keep the Approving Officer remarks visible while reviewing the returned worksheet.

## 3.6 Correct and resubmit a returned worksheet

> **As an Officer (PMC),** I want to correct my returned worksheet and resubmit it, so that the issues raised by my Approving Officer can be resolved and approval can proceed.

**Acceptance criteria**

- [ ] Clearly identify the submission as Returned.
- [ ] View remarks in the discussion panel.
- [ ] Edit the returned worksheet.
- [ ] Resubmit the revised worksheet to the same Approving Officer.
- [ ] Change the workflow status to Resubmitted.

---

# Epic 4: Review and Approval

**Primary persona: Approving Officer**

## 4.1 View submissions awaiting review

> **As an Approving Officer,** I want to view submissions assigned to me for review, so that I can manage my approval workload.

**Acceptance criteria**

- [ ] View submissions awaiting my decision.
- [ ] See the Officer and relevant request details.
- [ ] See submission status and applicable deadline information.
- [ ] Open a submission directly from the review list.
- [ ] Land on the review list after signing in whenever there are worksheets to approve, even with worksheets of my own, and see Reviews before Worksheets in the header.

## 4.2 Review an Officer submission

> **As an Approving Officer,** I want to review the submitted worksheet and its values, so that I can verify the information before deciding.

**Acceptance criteria**

- [ ] Open the submitted worksheet in read-only review mode. The AO does not edit; any correction goes back to the Officer via Return (4.3).
- [ ] Review every template-defined field.

## 4.3 Return a submission with remarks

> **As an Approving Officer,** I want to return a submission and explain what must be corrected, so that the Officer can revise the information.

**Acceptance criteria**

- [ ] Enter a remark in the discussion panel.
- [ ] Return the submission to the Officer.
- [ ] Change the workflow status to Returned.
- [ ] Make the remark visible to the Officer.

## 4.4 Approve a submission

> **As an Approving Officer,** I want to approve an acceptable submission, so that it can be included in the PMO's consolidated reporting.

**Acceptance criteria**

- [ ] Approve the complete submission.
- [ ] Change the workflow status to Approved.
- [ ] Make the approved worksheet available in the Master Worksheet.
- [ ] Update PMO progress and submission status.

---

# Epic 5: Deadline Automation

**Primary persona: System / PMO**

## 5.1 Auto-approve after the deadline

> **As a PMO,** I want submitted items that remain undecided after the deadline to be automatically approved, so that the collation exercise can progress without an outstanding AO decision.

**Acceptance criteria**

- [ ] Auto-approve submissions that are awaiting an AO decision (Submitted or Resubmitted) when the request deadline passes.
- [ ] Auto-approve Draft and Returned worksheets that have any values filled in, as filled, keeping blank cells.
- [ ] Mark Drafts with no values as Not submitted and exclude them from the Master Worksheet.
- [ ] Lock worksheets after the deadline. The deadline is a calendar date that closes at 23:59 SGT.
- [ ] Record the status as Auto-approved, distinct from Approved by AO.
- [ ] Include Auto-approved worksheets in the Master Worksheet.

---

# Phase 2 enhancements

_Built as part of Phase 1._

## 6.1 Import worksheet data

> **As an Officer (PMC),** I want to import worksheet data from Excel, so that I can reduce repetitive manual entry if I already have the data collated previously.

**Acceptance criteria**

- [ ] Select **Import Excel** from the worksheet toolbar.
- [ ] Match columns to the template fields by header name, ignoring case and spacing. File Upload fields cannot be imported.
- [ ] Coerce and type-check values like typed or pasted cells. Skip and report a row with an invalid value, and drop blank rows.
- [ ] Fill the worksheet as a draft from the first valid imported row, and report any further rows in the file.
- [ ] Review and edit imported data before submission. Required fields are still enforced on submit.

---

# Epic 7: Accounts, Sign-in and Audit

**Primary persona: Super admin**

## 7.1 Sign in

> **As a user,** I want to sign in with my email and password, so that I see only the screens and data my role allows.

**Acceptance criteria**

- [ ] Sign in with the email held in the people directory and a password. The super admin is a person too, with their own email.
- [ ] One account per person. The PMO flag, and any Officer or AO assignments, decide what the account sees.
- [ ] Hash passwords with argon2id, with a minimum length of 12.
- [ ] Rate-limit logins, and lock the account after repeated failures.
- [ ] Keep sessions on the server, in httpOnly cookies.

## 7.2 Manage accounts

> **As the super admin,** I want to create, disable and reset accounts and grant the PMO flag, so that only the right people can use the tool.

**Acceptance criteria**

- [ ] Create one super admin on first boot from environment variables. Nothing is hardcoded.
- [ ] Do not force a password change at the super admin's first login, and exempt that password from the 12-character minimum, so local testing can use a simple `superadmin` / `superadmin` (the `.env.sample` default). Use real values anywhere beyond a developer machine.
- [ ] Let only the super admin create, disable and reset accounts, and grant or remove the PMO flag.
- [ ] Give a new account or a password reset a one-time setup link that expires in 72 hours. The admin passes the link on, since there is no email in Phase 1. No passwords are generated or shared.
- [ ] Activate an account for a person who came from a group upload, who has a people record but no account until then.

## 7.3 Recover the super admin password

> **As the super admin,** I want a command that resets my password, so that losing it doesn't lock everyone out.

**Acceptance criteria**

- [ ] Run a CLI command that prints a one-time reset link for the super admin.

## 7.4 View the audit history

> **As a PMO or the super admin,** I want to see who did what and when, so that every change can be traced.

**Acceptance criteria**

- [ ] Record template edits, request launch, submit, return, resubmit, approve and auto-approve.
- [ ] Record account events: creation, activation, disabling, password resets and PMO flag changes.
- [ ] Show who did it and when, filterable and paged.

---

# Workflow status model

| Status        | Primary owner    | Meaning                                                              |
| ------------- | ---------------- | -------------------------------------------------------------------- |
| Draft         | Officer          | Worksheet is still being prepared.                                   |
| Submitted     | Approving Officer | Officer has submitted the worksheet for review.                     |
| Returned      | Officer          | AO has returned the worksheet with remarks.                          |
| Resubmitted   | Approving Officer | Officer has corrected and resubmitted the worksheet.                |
| Approved      | PMO / System     | AO has approved the submission; the worksheet is available for consolidation. |
| Auto-approved | PMO / System     | System approved an eligible undecided submission after the deadline. |
| Not submitted | PMO / System     | Deadline passed with no values; excluded from the Master Worksheet.    |

Submitted and Resubmitted both display as "Awaiting review", with a "Resubmitted" tag on the second. These are the stored statuses, plus Not submitted.
