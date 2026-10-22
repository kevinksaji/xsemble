import type { z } from "zod";

export type ActionFailure = {
  ok: false;
  error: string;
  fieldErrors?: Record<string, string>;
};
export type ActionResult<T = void> = { ok: true; data: T } | ActionFailure;

export function ok(): { ok: true; data: void };
export function ok<T>(data: T): { ok: true; data: T };
export function ok(data?: unknown): { ok: true; data: unknown } {
  return { ok: true, data };
}

export function fail(
  error: string,
  fieldErrors?: Record<string, string>,
): ActionFailure {
  return { ok: false, error, fieldErrors };
}

/** Flattens Zod issues into `{ "path.to.field": "message" }` plus a summary error. */
export function zodFail(
  error: z.ZodError,
): ActionFailure & { fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    fieldErrors[key] ??= issue.message;
  }
  return {
    ok: false,
    error: error.issues[0]?.message ?? "Invalid input",
    fieldErrors,
  };
}
