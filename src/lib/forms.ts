import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import type { z } from "zod";

import type { ActionFailure } from "@/lib/action-result";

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
 * Puts a Server Action's field errors on the matching inputs (`zodFail` keys are field paths);
 * a failure with none goes to `root.server` so `errorMessages` still shows it.
 */
export function setServerErrors<T extends FieldValues>(
  setError: UseFormSetError<T>,
  failure: ActionFailure,
): void {
  const fieldErrors = Object.entries(failure.fieldErrors ?? {}).filter(
    ([path]) => path !== "_",
  );
  for (const [path, message] of fieldErrors)
    setError(path as Path<T>, { type: "server", message });
  if (fieldErrors.length === 0)
    setError("root.server", { type: "server", message: failure.error });
}
