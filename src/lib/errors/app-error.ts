import { type ErrorArgs, type ErrorCode, errorMessage } from "./catalog";
import { type ActionFailure, failure } from "./result";

/**
 * A failure that is thrown rather than returned. Expected outcomes are normally *returned*
 * (`failure()` in `result.ts`); throw an `AppError` only when returning isn't practical: to abort
 * a database transaction so its work is rolled back, or from code nested too deep to return.
 * Every boundary (`defineAction`, route handlers, repositories that wrap a transaction) turns it
 * back into the failure it carries.
 *
 *     throw new AppError("group_deleted");
 *     throw new AppError("prefill_rejected", { params: { source }, fieldErrors });
 *     throw new AppError(failureReturnedByAHelper);
 */
export class AppError<C extends ErrorCode = ErrorCode> extends Error {
  readonly failure: ActionFailure;

  constructor(
    ...args: [failure: ActionFailure] | [code: C, ...options: ErrorArgs<C>]
  ) {
    const [first, ...rest] = args;
    const carried =
      typeof first === "string"
        ? failure(first, ...(rest as ErrorArgs<C>))
        : first;
    const options = rest[0] as { cause?: unknown } | undefined;
    super(carried.message, { cause: options?.cause });
    this.name = "AppError";
    this.failure = carried;
  }

  get code(): ErrorCode {
    return this.failure.code;
  }

  get kind(): ActionFailure["kind"] {
    return this.failure.kind;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

/**
 * Anything thrown, as a failure. An `AppError` gives back the failure it carries; anything else
 * becomes `unexpected` with `ref`, and its own message is never passed on (it may hold internals).
 */
export function toFailure(error: unknown, ref?: string): ActionFailure {
  if (isAppError(error) && error.kind !== "unexpected") return error.failure;
  return {
    ok: false,
    kind: "unexpected",
    code: "unexpected",
    message: errorMessage("unexpected"),
    ...(ref && { ref }),
  };
}
