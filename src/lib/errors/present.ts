import type { ErrorKind } from "./catalog";
import { type ActionFailure, failure } from "./result";

/**
 * How the UI presents a failure, decided by its `kind` alone, so every screen behaves the same.
 * Isomorphic and free of React, so the rules are unit-tested.
 *
 * - `invalid_input`, `already_exists`: the user fixes their input. A form that shows its own
 *   errors (`inline`) gets no toast; anything else gets one.
 * - `conflict`: the data changed under them, so the toast stays and offers Reload.
 * - `precondition_failed`, `not_found`: the state moved on (deadline passed, deleted), so the
 *   page's server data is refreshed to show it.
 * - `unauthenticated`: back to sign-in.
 * - `unavailable`, `unexpected`: the toast stays until closed, with the reference for support.
 */

/** What happens after the message is shown. */
export type Recovery = "none" | "refresh" | "reload" | "sign_in";

export type Presentation = {
  /** The toast to show; null when the form shows the failure itself. */
  toast: {
    message: string;
    description?: string;
    /** Stays until the user closes it (WCAG 2.2.1: no time limit on reading errors). */
    persistent: boolean;
  } | null;
  recovery: Recovery;
};

const RECOVERY: Record<ErrorKind, Recovery> = {
  invalid_input: "none",
  unauthenticated: "sign_in",
  forbidden: "none",
  not_found: "refresh",
  already_exists: "none",
  conflict: "reload",
  precondition_failed: "refresh",
  rate_limited: "none",
  unavailable: "none",
  unexpected: "none",
};

/** Kinds a form can show beside its fields instead of in a toast. */
const FORM_KINDS: ReadonlySet<ErrorKind> = new Set([
  "invalid_input",
  "already_exists",
]);

const PERSISTENT_KINDS: ReadonlySet<ErrorKind> = new Set([
  "conflict",
  "unavailable",
  "unexpected",
]);

/** The reference support needs, worded for the user. */
export const referenceText = (ref: string) => `Reference: ${ref}`;

/**
 * What a toast says beneath the message: the whole-form problems that came with it (such as why
 * a pre-fill file was refused), and the reference for an unexpected failure.
 */
export function failureDetail(failure: ActionFailure): string | undefined {
  const lines = [...(failure.fieldErrors?.[""] ?? [])];
  if (failure.ref) lines.push(referenceText(failure.ref));
  return lines.length > 0 ? lines.join(" ") : undefined;
}

export function presentFailure(
  failure: ActionFailure,
  { inline = false }: { inline?: boolean } = {},
): Presentation {
  const shownInForm = inline && FORM_KINDS.has(failure.kind);
  return {
    toast: shownInForm
      ? null
      : {
          message: failure.message,
          description: failureDetail(failure),
          persistent: PERSISTENT_KINDS.has(failure.kind),
        },
    recovery: RECOVERY[failure.kind],
  };
}

/**
 * A Server Action that threw instead of returning a result: the request never reached the
 * server (offline, timed out) or the server crashed outside `defineAction`. In production Next.js
 * replaces a server error with one carrying only a `digest`, which `onRequestError` logged; it is
 * shown as the reference.
 */
export function failureFromThrown(
  error: unknown,
  { online }: { online: boolean },
): ActionFailure {
  const digest =
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof error.digest === "string"
      ? error.digest
      : undefined;
  if (!digest && (!online || error instanceof TypeError))
    return failure("connection_failed");
  return { ...failure("unexpected"), ...(digest && { ref: digest }) };
}
