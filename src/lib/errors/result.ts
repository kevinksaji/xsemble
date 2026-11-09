import type { z } from "zod";

import { isAppError } from "./app-error";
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
 * caller only ever handles this one shape.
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
  return {
    ok: false,
    kind: kindOf(code),
    code,
    message: errorMessage(code, paramsOf(options)),
    ...(options?.fieldErrors && { fieldErrors: options.fieldErrors }),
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

/**
 * Anything thrown, as a failure. An `AppError` keeps its code; anything else becomes
 * `unexpected` with `ref`, and its own message is never passed on (it may hold internals).
 */
export function toFailure(error: unknown, ref?: string): ActionFailure {
  if (isAppError(error) && error.kind !== "unexpected")
    return {
      ok: false,
      kind: error.kind,
      code: error.code,
      message: error.message,
      ...(error.fieldErrors && { fieldErrors: error.fieldErrors }),
    };
  return {
    ok: false,
    kind: "unexpected",
    code: "unexpected",
    message: errorMessage("unexpected"),
    ...(ref && { ref }),
  };
}
