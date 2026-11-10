import "server-only";

import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";

import { errorMessage } from "@/lib/errors/catalog";
import {
  type ActionFailure,
  type ActionResult,
  type FormState,
  fromZodError,
} from "@/lib/errors/result";
import { reportFailure } from "@/lib/errors/server";

type ActionConfig<U, S extends z.ZodType> = {
  /** Names the action in logs, e.g. `"groups.create"`. */
  name: string;
  /**
   * Who may call it: a DAL guard such as `requirePmo`, or `noAuth` for a public action. Runs
   * before the input is read, so an unauthorised caller learns nothing about it.
   */
  auth: () => Promise<U>;
  /**
   * Validates the input; a rejection comes back as `invalid_input` with field errors. A rule's
   * own message is kept; Zod's built-in technical wording (a tampered or buggy request) is
   * replaced with the catalog's plain `invalid_input` message.
   */
  input: S;
};

type Handler<U, S extends z.ZodType, T> = (
  input: z.output<S>,
  context: { user: U },
) => Promise<ActionResult<T>>;

/**
 * Defines a Server Action. Every action has the same steps, so they live here once:
 *
 * 1. `auth` checks the caller. A guard's `redirect()` / `forbidden()` passes through to Next.js.
 * 2. `input` is parsed with Zod.
 * 3. The handler returns the expected outcome: `ok(data)` or `failure(code)`.
 * 4. Anything thrown becomes a failure: an `AppError` keeps its code; anything else is
 *    `unexpected`, logged with a reference, and its details never reach the browser.
 *    `notFound()` and `redirect()` are rethrown for Next.js to handle.
 *
 * Failures handled here never reach `onRequestError` (instrumentation.ts), so they are logged
 * here instead.
 *
 *     "use server";
 *     export const createGroupAction = defineAction(
 *       { name: "groups.create", auth: requirePmo, input: groupSchema },
 *       async (group, { user }) => ok(await createGroup(actorOf(user), group)),
 *     );
 */
export function defineAction<U, S extends z.ZodType, T>(
  config: ActionConfig<U, S>,
  handler: Handler<U, S, T>,
): (input: z.input<S>) => Promise<ActionResult<T>> {
  // The parameter type only helps callers; the input is untrusted and always parsed.
  return async (input: unknown) => {
    try {
      const user = await config.auth();
      const parsed = config.input.safeParse(input, {
        error: () => errorMessage("invalid_input"),
      });
      if (!parsed.success) return fromZodError(parsed.error);
      return await handler(parsed.data, { user });
    } catch (error) {
      unstable_rethrow(error);
      return reportFailure(error, { action: config.name });
    }
  };
}

/**
 * Defines the Server Action of a native `<form action>` used with `useActionState` (sign-in,
 * setup link, change password: simple forms the server decides). The same steps as
 * `defineAction`, taking the form's `FormData`:
 *
 * - On a refusal it returns the failure plus the submitted values named in `keep`, so the form
 *   can show them again. Never list a password there.
 * - On success the handler redirects (`redirect()` passes through to Next.js).
 */
export function defineFormAction<U, S extends z.ZodType>(
  config: ActionConfig<U, S> & {
    /** Fields sent back on a refusal so the form keeps them. Never passwords. */
    keep?: readonly string[];
  },
  handler: (
    input: z.output<S>,
    context: { user: U },
  ) => Promise<ActionFailure | void>,
): (previous: FormState, formData: FormData) => Promise<FormState> {
  return async (_previous, formData) => {
    const fields: Record<string, string> = {};
    for (const [key, value] of formData)
      if (typeof value === "string") fields[key] = value;
    const refuse = (failure: ActionFailure): FormState => ({
      ...failure,
      values: Object.fromEntries(
        (config.keep ?? []).flatMap((k) =>
          k in fields ? [[k, fields[k]]] : [],
        ),
      ),
    });
    try {
      const user = await config.auth();
      const parsed = config.input.safeParse(fields, {
        error: () => errorMessage("invalid_input"),
      });
      if (!parsed.success) return refuse(fromZodError(parsed.error));
      const refused = await handler(parsed.data, { user });
      return refused ? refuse(refused) : undefined;
    } catch (error) {
      unstable_rethrow(error);
      return refuse(reportFailure(error, { action: config.name }));
    }
  };
}

/** `auth` for an action anyone may call, such as signing in. */
export async function noAuth(): Promise<null> {
  return null;
}
