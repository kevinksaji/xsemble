import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import type { z } from "zod";

import type { ActionFailure } from "@/lib/errors/result";

const META_KEYS = new Set(["message", "type", "types", "ref"]);

/**
 * Every message in a React Hook Form error tree (`formState.errors` or any branch of it), in
 * field order without repeats — for `ErrorSummary`.
 */
export function errorMessages(errors: object | undefined): string[] {
  const out = new Set<string>();
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const { message } = node as { message?: unknown };
    if (typeof message === "string" && message) out.add(message);
    for (const [key, child] of Object.entries(node))
      if (!META_KEYS.has(key)) walk(child);
  };
  walk(errors);
  return [...out];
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
 * schema, so their field paths are the form's. Whole-form problems (the `""` path), and the
 * failure's message when no field is named, go to `root.server…` so `errorMessages` still
 * shows them.
 */
export function setServerErrors<T extends FieldValues>(
  setError: UseFormSetError<T>,
  failure: ActionFailure,
): void {
  const { "": general = [], ...fields } = failure.fieldErrors ?? {};
  const named = Object.entries(fields);
  for (const [path, messages] of named)
    setError(path as Path<T>, { type: "server", message: messages.join(" ") });
  const rootMessages = new Set([
    ...(named.length === 0 ? [failure.message] : []),
    ...general,
  ]);
  [...rootMessages].forEach((message, i) =>
    setError(`root.server${i === 0 ? "" : i}`, { type: "server", message }),
  );
}
