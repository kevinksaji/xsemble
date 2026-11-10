import type { z } from "zod";

import {
  type ErrorArgs,
  type ErrorCode,
  type ErrorKind,
  errorMessage,
  kindOf,
  paramsOf,
} from "./catalog";

/**
 * What a Server Action returns. Next.js models expected errors as return values; a thrown error
 * is for bugs and outages, and `defineAction` turns those into an `unexpected` failure too, so a
 * caller only ever handles this one shape. Repositories return the same failure for their
 * expected outcomes.
 */

/** Field path ("members.0.email", "" for the whole form) → every message for that field. */
export type FieldErrors = Record<string, string[]>;

export type ActionSuccess<T> = { ok: true; data: T };

export type ActionFailure = {
  ok: false;
  kind: ErrorKind;
  code: ErrorCode;
  /** User-facing, from the catalog (or a field's own message for invalid input). */
  message: string;
  fieldErrors?: FieldErrors;
  /** Unexpected failures only: matches the server log entry holding the details. */
  ref?: string;
};

export type ActionResult<T = void> = ActionSuccess<T> | ActionFailure;

/**
 * What a native form's Server Action (`defineFormAction`, `useActionState`) returns: `undefined`
 * before the first submit, or why the submit was refused, with the values the user typed so the
 * form can keep them. Passwords are never sent back. Success redirects instead of returning.
 */
export type FormState =
  (ActionFailure & { values?: Record<string, string> }) | undefined;

export function ok(): ActionSuccess<void>;
export function ok<T>(data: T): ActionSuccess<T>;
export function ok(data?: unknown): ActionSuccess<unknown> {
  return { ok: true, data };
}

/** An expected failure, returned as a value. */
export function failure<C extends ErrorCode>(
  code: C,
  ...[options]: ErrorArgs<C>
): ActionFailure {
  const message = errorMessage(code, paramsOf(options));
  const fieldErrors: FieldErrors = { ...options?.fieldErrors };
  if (options?.field)
    fieldErrors[options.field] = [
      ...(fieldErrors[options.field] ?? []),
      message,
    ];
  return {
    ok: false,
    kind: kindOf(code),
    code,
    message,
    ...(Object.keys(fieldErrors).length > 0 && { fieldErrors }),
  };
}

/**
 * A schema's rejection: every issue under its field path, and the first issue's message as the
 * summary for callers with no form to show the fields on.
 */
export function fromZodError(error: z.ZodError): ActionFailure {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const messages = (fieldErrors[issue.path.map(String).join(".")] ??= []);
    if (!messages.includes(issue.message)) messages.push(issue.message);
  }
  return {
    ok: false,
    kind: "invalid_input",
    code: "invalid_input",
    message: error.issues[0]?.message ?? errorMessage("invalid_input"),
    fieldErrors,
  };
}
