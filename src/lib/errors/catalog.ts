/**
 * The failure model. Every failure has:
 * - a coarse `kind`, which decides how it is treated (where the UI shows it, which HTTP status a
 *   route handler sends). Modelled on the gRPC / tRPC canonical codes.
 * - a specific `code`, which decides the words. Every message lives here, once.
 *
 * Isomorphic (no server-only imports), so client code can use the kinds, codes and types.
 */

export const ERROR_KINDS = [
  /** The request's data is wrong; field-level detail usually comes with it. */
  "invalid_input",
  /** Not signed in, or the session ended. */
  "unauthenticated",
  /** Signed in, but not allowed to do this. */
  "forbidden",
  /** It doesn't exist, or the caller may not know it exists. */
  "not_found",
  /** Clashes with something that already exists (a name taken); the user changes their input. */
  "already_exists",
  /** It changed while the user was working (another tab, another person); they need to reload. */
  "conflict",
  /** Not possible in the current state (deadline passed, wrong workflow status). */
  "precondition_failed",
  /** Too many attempts. */
  "rate_limited",
  /** A dependency (the database) is down for now; trying later may work. */
  "unavailable",
  /** A bug or an outage. The details stay in the server log; the user sees a reference. */
  "unexpected",
] as const;
export type ErrorKind = (typeof ERROR_KINDS)[number];

/** The HTTP status for each kind (route handlers, RFC 9457 problem details). */
export const HTTP_STATUS: Record<ErrorKind, number> = {
  invalid_input: 422,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  already_exists: 409,
  conflict: 409,
  precondition_failed: 409,
  rate_limited: 429,
  unavailable: 503,
  unexpected: 500,
};

type Definition = {
  kind: ErrorKind;
  /** A full sentence, or a function of the code's parameters that returns one. */
  message: string | ((params: never) => string);
};

const ONE_TO_NINE = [
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
];

/** SGDS: spell out one to nine, use numerals from 10. Capitalised, for the start of a sentence. */
function countAtStart(n: number): string {
  return ONE_TO_NINE[n - 1] ?? n.toLocaleString("en-SG");
}

/** "Sarah Tan", "Sarah Tan and Bryan Koh", "Sarah Tan, Bryan Koh and Aisha Rahman". */
function nameList(names: string[]): string {
  return names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * Every error code and its message. Domain codes are added here, never written inline.
 *
 * Copy follows the Singapore Government Design System (SGDS) writing guide and the Digital
 * Service Standards' error controls (WU-10, WU-11):
 * - State what happened, then what to do next. Do not blame the user.
 * - Plain, non-technical language: no internal names, markup or system detail.
 * - Full sentences in sentence case, each ending in a full stop.
 * - No contractions ("do not", never "don't") and no "please". UK spelling, with -ise.
 * - "Must" only for legal obligations; "need to" for steps the user has to take.
 * The mechanical rules are enforced by `errors.test.ts`.
 */
export const ERRORS = {
  // ─── General ──────────────────────────────────────────────────────────────────
  invalid_input: {
    kind: "invalid_input",
    message: "Some of the details are not valid. Check them and try again.",
  },
  unauthenticated: {
    kind: "unauthenticated",
    message: "Your session has ended. Sign in again to continue.",
  },
  forbidden: {
    kind: "forbidden",
    message:
      "You do not have permission to do this. Ask your administrator if you need access.",
  },
  not_found: {
    kind: "not_found",
    message: "We could not find this. It may have been deleted.",
  },
  conflict: {
    kind: "conflict",
    message:
      "Someone else changed this while you were working. Reload to see the latest version.",
  },
  rate_limited: {
    kind: "rate_limited",
    message: "Too many attempts. Wait a few minutes and try again.",
  },
  unavailable: {
    kind: "unavailable",
    message: "xSemble is not available right now. Try again in a few minutes.",
  },
  connection_failed: {
    kind: "unavailable",
    message:
      "xSemble could not be reached. Check your connection, then try again.",
  },
  unexpected: {
    kind: "unexpected",
    message:
      "Something went wrong on our side. Try again, and if it keeps happening, contact support with the reference shown.",
  },

  // ─── Signing in ────────────────────────────────────────────────────────────────
  sign_in_failed: {
    kind: "unauthenticated",
    // 7.1 — the same reply for an unknown email, a wrong password, a locked or disabled account.
    message: "The email or password is not correct. Check them and try again.",
  },
  current_password_wrong: {
    kind: "invalid_input",
    message: "This is not your current password. Check it and try again.",
  },
  setup_link_invalid: {
    kind: "precondition_failed",
    message:
      "This link has expired or has already been used. Ask your administrator for a new one.",
  },

  // ─── Spreadsheets ───────────────────────────────────────────────────
  file_required: { kind: "invalid_input", message: "Choose a file to upload." },
  file_too_large: {
    kind: "invalid_input",
    message: ({ maxMb }: { maxMb: number }) =>
      `The file is too large. Upload a file under ${maxMb} MB.`,
  },
  file_type_unsupported: {
    kind: "invalid_input",
    message:
      "This type of file cannot be read. Upload an Excel (.xlsx) or CSV (.csv) file.",
  },
  file_unreadable: {
    kind: "invalid_input",
    message:
      "This file could not be read. Check that it opens in Excel, then upload it again.",
  },
  sheet_empty: {
    kind: "invalid_input",
    message:
      "The workbook has no worksheets. Upload a file with at least one sheet.",
  },
  sheet_too_many_rows: {
    kind: "invalid_input",
    message: ({ max }: { max: number }) =>
      `The file has too many rows. Upload at most ${max.toLocaleString("en-SG")} rows at a time.`,
  },
  sheet_needs_headers: {
    kind: "invalid_input",
    message: "The first row needs to contain the column headers.",
  },

  // ─── Accounts (7.2) ───────────────────────────────────────────────────────────
  account_exists: {
    kind: "already_exists",
    message: "This person already has an account.",
  },
  email_in_directory: {
    kind: "already_exists",
    message:
      "Someone in the directory already has this email. Activate their account instead.",
  },
  account_disabled: {
    kind: "precondition_failed",
    message:
      "This account is disabled. Enable it before you send a reset link.",
  },
  super_admin_reset_on_server: {
    kind: "precondition_failed",
    message:
      "The super admin's password can only be reset on the server. Ask your system administrator.",
  },
  super_admin_cannot_disable: {
    kind: "precondition_failed",
    message: "The super admin account cannot be disabled.",
  },
  super_admin_not_pmo: {
    kind: "precondition_failed",
    message:
      "The super admin cannot be given the PMO role. Create a separate account for PMO work.",
  },

  // ─── Groups (2.3, 2.11) ───────────────────────────────────────────────────────
  group_name_taken: {
    kind: "already_exists",
    message: "A group with this name already exists. Choose a different name.",
  },
  group_member_repeated: {
    kind: "invalid_input",
    message: ({ name }: { name: string }) =>
      `${name} is in the group more than once. Remove the repeated entry.`,
  },
  group_deleted: {
    kind: "not_found",
    message: "This group has been deleted. Choose another group.",
  },

  // ─── Templates (Epic 1) ───────────────────────────────────────────────────────
  template_name_taken: {
    kind: "already_exists",
    message:
      "A template with this name already exists. Choose a different name.",
  },
  template_stale: {
    kind: "conflict",
    message:
      "Someone else saved this template while you were editing. Reload to see their changes.",
  },
  template_deleted: {
    kind: "not_found",
    message: "This template has been deleted. Choose another template.",
  },

  // ─── Launching requests (2.1, 2.7, 2.10) ──────────────────────────────────────
  recipients_required: {
    kind: "invalid_input",
    message: "Select at least one recipient.",
  },
  recipients_not_in_group: {
    kind: "invalid_input",
    message:
      "Some selected recipients are not in this group. Choose the group again and tick its members.",
  },
  prefill_rejected: {
    kind: "invalid_input",
    message: ({ source }: { source: string }) =>
      `The pre-fill data from ${source} cannot be used. Fix the problems listed, then try again.`,
  },
  prefill_source_unavailable: {
    kind: "not_found",
    message:
      "That earlier request cannot pre-fill this template. Choose another request.",
  },
  officers_after_deadline: {
    kind: "precondition_failed",
    message: "The deadline has passed, so officers can no longer be added.",
  },
  request_group_deleted: {
    kind: "precondition_failed",
    message: "This request's group has been deleted, so no one can be added.",
  },
  already_in_request: {
    kind: "already_exists",
    message: ({ names }: { names: string[] }) =>
      names.length === 1
        ? `${names[0]} already has a worksheet in this request.`
        : `${nameList(names)} already have worksheets in this request.`,
  },

  // ─── Worksheets (Epic 3) ──────────────────────────────────────────────────────
  worksheet_deadline_passed: {
    kind: "precondition_failed",
    message: "The deadline has passed, so this worksheet is locked.",
  },
  not_your_turn: {
    kind: "precondition_failed",
    message:
      "This worksheet is not with you at the moment, so you cannot change it now.",
  },
  worksheet_stale: {
    kind: "conflict",
    message:
      "This worksheet changed in another tab or window. Reload to continue.",
  },
  approval_chain_fixed: {
    kind: "precondition_failed",
    message:
      "Your approvers cannot change after the worksheet has been submitted.",
  },
  approval_chain_invalid: {
    kind: "invalid_input",
    message:
      "Some of the approvers you chose cannot approve this worksheet. Choose someone else where shown.",
  },
  approver_is_self: {
    kind: "invalid_input",
    message: "You cannot approve your own worksheet. Choose someone else.",
  },
  approver_repeated: {
    kind: "invalid_input",
    message:
      "This person already approves at another level. Choose someone else.",
  },
  approver_inactive: {
    kind: "invalid_input",
    message:
      "This person does not have an active account. Choose someone else.",
  },
  submission_details_missing: {
    kind: "invalid_input",
    message:
      "Enter your project and choose an approver for every level before you submit.",
  },
  project_required: { kind: "invalid_input", message: "Enter your project." },
  approver_required: {
    kind: "invalid_input",
    message: ({ level }: { level: string }) =>
      `Choose who approves as ${level}.`,
  },
  worksheet_empty: {
    kind: "invalid_input",
    message: "The worksheet is empty. Fill it in before you submit.",
  },
  worksheet_has_issues: {
    kind: "invalid_input",
    message: ({ count }: { count: number }) =>
      count === 1
        ? "One cell needs fixing before you can submit. It is highlighted in the worksheet."
        : `${countAtStart(count)} cells need fixing before you can submit. They are highlighted in the worksheet.`,
  },
  status_changed: {
    kind: "conflict",
    message:
      "This worksheet's status has changed. Reload to see where it is now.",
  },

  // ─── Review (Epic 4) ──────────────────────────────────────────────────────────
  too_many_selected: {
    kind: "invalid_input",
    message: ({ max }: { max: number }) =>
      `Select ${max} worksheets or fewer, then approve again.`,
  },
  submission_auto_approved: {
    kind: "precondition_failed",
    message:
      "The deadline has passed, so this submission has been auto-approved.",
  },
  return_needs_remark: {
    kind: "invalid_input",
    message: "Add a remark that explains what needs to change.",
  },

  // ─── Remarks (3.3, 4.3) ───────────────────────────────────────────────────────
  remarks_not_participant: {
    kind: "forbidden",
    message: "Only the officer and their approvers can add remarks.",
  },
  remarks_closed: {
    kind: "precondition_failed",
    message: "The deadline has passed, so remarks are closed.",
  },
  remarks_officer_turn: {
    kind: "precondition_failed",
    message:
      "You can add remarks only while the worksheet is a draft or has been returned.",
  },
  remarks_approver_turn: {
    kind: "precondition_failed",
    message:
      "You can add remarks only while the worksheet is waiting for your review.",
  },
  remark_locked: {
    kind: "precondition_failed",
    message: "This remark can no longer be changed.",
  },
} as const satisfies Record<string, Definition>;

export type ErrorCode = keyof typeof ERRORS;

/** The parameters a code's message takes, or `undefined` when its message is fixed text. */
export type ErrorParams<C extends ErrorCode> =
  (typeof ERRORS)[C]["message"] extends (params: infer P) => string
    ? P
    : undefined;

type ErrorOptions = {
  /** Field path ("members.0.email") → every message for that field. */
  fieldErrors?: Record<string, string[]>;
  /** Also show the code's own message on this field (e.g. "name" for a taken name). */
  field?: string;
  cause?: unknown;
};

/** The options for raising `C`: `params` is required exactly when its message takes them. */
export type ErrorArgs<C extends ErrorCode> =
  ErrorParams<C> extends undefined
    ? [options?: ErrorOptions]
    : [options: ErrorOptions & { params: ErrorParams<C> }];

export function kindOf(code: ErrorCode): ErrorKind {
  return ERRORS[code].kind;
}

/** The user-facing message for a code. Callers go through `AppError` or `failure()`. */
export function errorMessage(code: ErrorCode, params?: unknown): string {
  const { message } = ERRORS[code] as Definition;
  return typeof message === "function"
    ? (message as (params: unknown) => string)(params)
    : message;
}

/** The `params` out of a code's options, whichever shape they have. */
export function paramsOf(options: unknown): unknown {
  return typeof options === "object" && options !== null && "params" in options
    ? options.params
    : undefined;
}
