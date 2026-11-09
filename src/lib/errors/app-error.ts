import {
  type ErrorArgs,
  type ErrorCode,
  type ErrorKind,
  errorMessage,
  kindOf,
  paramsOf,
} from "./catalog";

/**
 * A failure that is thrown rather than returned. Expected outcomes are normally *returned*
 * (`failure()` in `result.ts`); throw an `AppError` only when returning isn't practical: to abort
 * a database transaction so its work is rolled back, or from code nested too deep to return.
 * Every boundary (`defineAction`, route handlers) turns it into the same failure a returned one
 * would be.
 */
export class AppError<C extends ErrorCode = ErrorCode> extends Error {
  readonly code: C;
  readonly kind: ErrorKind;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(code: C, ...[options]: ErrorArgs<C>) {
    super(errorMessage(code, paramsOf(options)), { cause: options?.cause });
    this.name = "AppError";
    this.code = code;
    this.kind = kindOf(code);
    this.fieldErrors = options?.fieldErrors;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
