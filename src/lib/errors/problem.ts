import { HTTP_STATUS } from "./catalog";
import type { ActionFailure } from "./result";

/**
 * Route handler errors as RFC 9457 Problem Details (`application/problem+json`).
 *
 * `type` is `about:blank`: these endpoints are called only by this app's own UI, so the problem
 * carries no meaning beyond its HTTP status, and `title` is that status's standard phrase
 * (RFC 9457 §4.2.1). What the UI branches on is the `code` extension member; `detail` is the
 * user-facing message, and field problems use the RFC's `errors` array with JSON Pointers.
 */

export const PROBLEM_CONTENT_TYPE = "application/problem+json";

const STATUS_TITLES: Record<number, string> = {
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  422: "Unprocessable Content",
  429: "Too Many Requests",
  500: "Internal Server Error",
  503: "Service Unavailable",
};

export type ProblemDetails = {
  type: "about:blank";
  title: string;
  status: number;
  detail: string;
  code: ActionFailure["code"];
  ref?: string;
  errors?: { detail: string; pointer: string }[];
};

/** A field path ("members.0.email") as a JSON Pointer fragment ("#/members/0/email"). */
function pointerFor(path: string): string {
  if (!path) return "#";
  const escape = (segment: string) =>
    segment.replaceAll("~", "~0").replaceAll("/", "~1");
  return `#/${path.split(".").map(escape).join("/")}`;
}

export function toProblem(failure: ActionFailure): ProblemDetails {
  const status = HTTP_STATUS[failure.kind];
  const errors = Object.entries(failure.fieldErrors ?? {}).flatMap(
    ([path, messages]) =>
      messages.map((detail) => ({ detail, pointer: pointerFor(path) })),
  );
  return {
    type: "about:blank",
    title: STATUS_TITLES[status],
    status,
    detail: failure.message,
    code: failure.code,
    ...(failure.ref && { ref: failure.ref }),
    ...(errors.length > 0 && { errors }),
  };
}

export function problemResponse(failure: ActionFailure): Response {
  const problem = toProblem(failure);
  return new Response(JSON.stringify(problem), {
    status: problem.status,
    headers: { "Content-Type": PROBLEM_CONTENT_TYPE },
  });
}
