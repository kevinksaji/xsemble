import "server-only";

import { unstable_rethrow } from "next/navigation";

import { logger } from "@/lib/logger";

import { isAppError } from "./app-error";
import { problemResponse } from "./problem";
import { newReference } from "./reference";
import { type ActionFailure, toFailure } from "./result";

/** Where a failure happened, for the log: e.g. `{ action: "groups.create" }`. */
export type FailureContext = Record<string, string>;

/**
 * Turns anything thrown into a failure and logs it. An expected `AppError` is logged at debug
 * level (it is a normal outcome); anything else is a bug or an outage, logged as an error with a
 * fresh reference that the user is shown.
 */
export function reportFailure(
  error: unknown,
  context: FailureContext,
): ActionFailure {
  if (isAppError(error) && error.kind !== "unexpected") {
    logger.debug({ ...context, code: error.code }, "Request refused");
    return toFailure(error);
  }
  const ref = newReference();
  logger.error({ ...context, ref, err: error }, "Unexpected failure");
  return toFailure(error, ref);
}

/**
 * For a Route Handler's `catch`: lets Next.js's own control flow (`notFound()`, `redirect()`)
 * through, and answers everything else as RFC 9457 problem details.
 *
 *     } catch (error) {
 *       return problemFromError(error, { route: "files.upload" });
 *     }
 */
export function problemFromError(
  error: unknown,
  context: FailureContext,
): Response {
  unstable_rethrow(error);
  return problemResponse(reportFailure(error, context));
}
