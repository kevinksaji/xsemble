import "server-only";

import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";

import { errorMessage } from "@/lib/errors/catalog";
import { type ActionResult, fromZodError } from "@/lib/errors/result";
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

/** `auth` for an action anyone may call, such as signing in. */
export async function noAuth(): Promise<null> {
  return null;
}
