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
  /** Clashes with a change someone else made (a stale edit, a name already taken). */
  "conflict",
  /** Not possible in the current state (deadline passed, wrong workflow status). */
  "precondition_failed",
  /** Too many attempts. */
  "rate_limited",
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
  conflict: 409,
  precondition_failed: 409,
  rate_limited: 429,
  unexpected: 500,
};

type Definition = {
  kind: ErrorKind;
  /** A full sentence, or a function of the code's parameters that returns one. */
  message: string | ((params: never) => string);
};

/**
 * Every error code and its message. Domain codes are added here, never written inline.
 *
 * Copy follows the Singapore Government Design System (SGDS) writing guide and the Digital
 * Service Standards' error controls (WU-10, WU-11):
 * - State what happened, then what to do next. Do not blame the user.
 * - Plain, non-technical language: no internal names, markup or system detail.
 * - Full sentences in sentence case, each ending in a full stop.
 * - No contractions ("do not", never "don't") and no "please". UK spelling, with -ise.
 * The mechanical rules are enforced by `errors.test.ts`.
 */
export const ERRORS = {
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
  unexpected: {
    kind: "unexpected",
    message:
      "Something went wrong on our side. Try again, and if it keeps happening, contact support with the reference shown.",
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
