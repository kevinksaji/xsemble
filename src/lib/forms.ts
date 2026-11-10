import type {
  FieldValues,
  Path,
  UseFormSetError,
  UseFormSetFocus,
} from "react-hook-form";
import type { z } from "zod";

import type { ActionFailure } from "@/lib/errors/result";

const META_KEYS = new Set(["message", "type", "types", "ref"]);

/** One problem in an `ErrorSummary`: its message, and how to reach the input it is about. */
export type Problem = { message: string; focus?: () => void };

/**
 * Every message in a React Hook Form error tree with the path of the field it belongs to, in
 * field order without repeated messages. Root errors (`root`, `root.server…`, an array's
 * `members.root`) have no input of their own.
 */
function errorEntries(
  errors: object | undefined,
): { path: string | null; message: string }[] {
  const out = new Map<string, string | null>();
  const walk = (node: unknown, path: string[]) => {
    if (!node || typeof node !== "object") return;
    const { message } = node as { message?: unknown };
    if (typeof message === "string" && message && !out.has(message))
      out.set(message, path.includes("root") ? null : path.join("."));
    for (const [key, child] of Object.entries(node))
      if (!META_KEYS.has(key)) walk(child, [...path, key]);
  };
  walk(errors, []);
  return [...out].map(([message, path]) => ({ path, message }));
}

/** Every message in a React Hook Form error tree (`formState.errors` or any branch of it). */
export function errorMessages(errors: object | undefined): string[] {
  return errorEntries(errors).map((e) => e.message);
}

/**
 * The form's errors for `ErrorSummary`, each linked to its input so the user can go straight to
 * it (SGDS error summary; DSS WU-10). Inputs reached this way need RHF's `ref` (`{...field}`).
 */
export function problemsFrom<T extends FieldValues>(
  errors: object | undefined,
  setFocus: UseFormSetFocus<T>,
): Problem[] {
  return errorEntries(errors).map(({ path, message }) => ({
    message,
    ...(path && { focus: () => setFocus(path as Path<T>) }),
  }));
}

/** The schema's messages for the current values, for live checklists such as "Before you launch". */
export function schemaProblems(schema: z.ZodType, values: unknown): string[] {
  const result = schema.safeParse(values);
  return result.success
    ? []
    : [...new Set(result.error.issues.map((i) => i.message))];
}

/**
 * Puts a Server Action's field errors on the matching inputs: actions parse the form's own
 * schema, so their field paths are the form's. Focus moves to the first of those inputs (DSS
 * WU-10). Whole-form problems (the `""` path), and the failure's message when no field is named,
 * go to `root.server…` so `errorMessages` and `FormErrors` still show them.
 */
export function setServerErrors<T extends FieldValues>(
  setError: UseFormSetError<T>,
  failure: ActionFailure,
): void {
  const { "": general = [], ...fields } = failure.fieldErrors ?? {};
  const named = Object.entries(fields);
  named.forEach(([path, messages], i) =>
    setError(
      path as Path<T>,
      { type: "server", message: messages.join(" ") },
      { shouldFocus: i === 0 },
    ),
  );
  const rootMessages = new Set([
    ...(named.length === 0 ? [failure.message] : []),
    ...general,
  ]);
  [...rootMessages].forEach((message, i) =>
    setError(`root.server${i === 0 ? "" : i}`, { type: "server", message }),
  );
}
