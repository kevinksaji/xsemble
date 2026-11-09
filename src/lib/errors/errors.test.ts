import { describe, expect, it } from "vitest";
import { z } from "zod";

import { AppError, isAppError } from "./app-error";
import {
  ERROR_KINDS,
  type ErrorCode,
  errorMessage,
  ERRORS,
  HTTP_STATUS,
} from "./catalog";
import { PROBLEM_CONTENT_TYPE, problemResponse, toProblem } from "./problem";
import { newReference } from "./reference";
import { failure, fromZodError, ok, toFailure } from "./result";

const codes = Object.keys(ERRORS) as ErrorCode[];

describe("error catalog", () => {
  it("gives every code a known kind, and every kind an HTTP status", () => {
    for (const code of codes) expect(ERROR_KINDS).toContain(ERRORS[code].kind);
    for (const kind of ERROR_KINDS)
      expect(HTTP_STATUS[kind]).toBeGreaterThan(0);
  });

  it.each(codes.filter((c) => typeof ERRORS[c].message === "string"))(
    "%s follows the copy rules",
    (code) => {
      expect(copyProblems(errorMessage(code))).toEqual([]);
    },
  );

  it("has copy rules that catch what they should", () => {
    expect(copyProblems("You don't have access.")).toContain("contraction");
    expect(copyProblems("It’s locked.")).toContain("contraction");
    expect(copyProblems("Please try again.")).toContain("please");
    expect(copyProblems("try again.")).toContain("sentence case");
    expect(copyProblems("Try again")).toContain("full stop");
    expect(copyProblems("Error: `x` failed.")).toContain("technical");
    // A possessive is not a contraction.
    expect(copyProblems("The agency's link has expired.")).toEqual([]);
  });
});

/**
 * The mechanical part of the copy rules in catalog.ts (SGDS writing guide): sentence case, a
 * closing full stop, no contractions, no "please", no markup or technical leftovers. Plain
 * language and "say what to do next" need a human reviewer.
 */
function copyProblems(message: string): string[] {
  const problems: string[] = [];
  if (!/^[A-Z]/.test(message)) problems.push("sentence case");
  if (!message.endsWith(".")) problems.push("full stop");
  // n't, 're, 've, 'll, 'd, 'm, and the common "it's"-type forms; straight or curly apostrophe.
  if (
    /\b\w+n['’]t\b|\b\w+['’](re|ve|ll|d|m)\b|\b(it|that|there|what|who|here|let)['’]s\b/i.test(
      message,
    )
  )
    problems.push("contraction");
  if (/\bplease\b/i.test(message)) problems.push("please");
  if (/`|<|>|\b(error|exception|null|undefined)\b:/i.test(message))
    problems.push("technical");
  if (message.length > 160) problems.push("too long");
  return problems;
}

describe("AppError", () => {
  it("takes its kind and message from the catalog", () => {
    const error = new AppError("conflict", {
      fieldErrors: { name: ["Taken"] },
    });
    expect(error).toBeInstanceOf(Error);
    expect(isAppError(error)).toBe(true);
    expect(error).toMatchObject({
      name: "AppError",
      code: "conflict",
      kind: "conflict",
      message: errorMessage("conflict"),
      fieldErrors: { name: ["Taken"] },
    });
    expect(isAppError(new Error("x"))).toBe(false);
  });
});

describe("results", () => {
  it("builds successes and expected failures", () => {
    expect(ok()).toEqual({ ok: true, data: undefined });
    expect(ok({ id: 1 })).toEqual({ ok: true, data: { id: 1 } });
    expect(failure("not_found")).toEqual({
      ok: false,
      kind: "not_found",
      code: "not_found",
      message: errorMessage("not_found"),
    });
  });

  it("keeps every message of a Zod rejection under its field path", () => {
    const schema = z.object({
      name: z.string().min(1, "Enter a name"),
      members: z.array(
        z.object({
          email: z.email("Enter a valid email").min(30, "Use a longer email"),
        }),
      ),
    });
    const parsed = schema.safeParse({ name: "", members: [{ email: "x" }] });
    expect(parsed.success).toBe(false);
    const result = fromZodError(parsed.error!);
    expect(result).toMatchObject({
      ok: false,
      kind: "invalid_input",
      code: "invalid_input",
      message: "Enter a name",
    });
    expect(result.fieldErrors).toEqual({
      name: ["Enter a name"],
      "members.0.email": ["Enter a valid email", "Use a longer email"],
    });
  });

  it("puts a whole-form issue under the empty path", () => {
    const schema = z
      .object({ a: z.string(), b: z.string() })
      .refine((v) => v.a === v.b, "They must match");
    const parsed = schema.safeParse({ a: "1", b: "2" });
    expect(fromZodError(parsed.error!).fieldErrors).toEqual({
      "": ["They must match"],
    });
  });

  it("keeps an AppError's code, and hides anything else behind a reference", () => {
    expect(toFailure(new AppError("forbidden"))).toEqual({
      ok: false,
      kind: "forbidden",
      code: "forbidden",
      message: errorMessage("forbidden"),
    });
    const hidden = toFailure(new Error("password=hunter2 at db.ts:12"), "REF");
    expect(hidden).toEqual({
      ok: false,
      kind: "unexpected",
      code: "unexpected",
      message: errorMessage("unexpected"),
      ref: "REF",
    });
    expect(JSON.stringify(hidden)).not.toContain("hunter2");
  });
});

describe("references", () => {
  it("are short, unambiguous and distinct", () => {
    const refs = Array.from({ length: 200 }, newReference);
    for (const ref of refs)
      expect(ref).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
    expect(new Set(refs).size).toBe(refs.length);
  });
});

describe("RFC 9457 problem details", () => {
  it("describes a failure with its status, standard title and code", () => {
    expect(toProblem(failure("not_found"))).toEqual({
      type: "about:blank",
      title: "Not Found",
      status: 404,
      detail: errorMessage("not_found"),
      code: "not_found",
    });
    expect(toProblem(toFailure(new Error("x"), "AB12C-DE34F"))).toMatchObject({
      status: 500,
      title: "Internal Server Error",
      ref: "AB12C-DE34F",
    });
  });

  it("lists field problems with JSON Pointers", () => {
    const problem = toProblem(
      failure("invalid_input", {
        fieldErrors: {
          "": ["Fix the form"],
          "members.0.email": ["Enter a valid email"],
          "a/b": ["Odd key"],
        },
      }),
    );
    expect(problem.status).toBe(422);
    expect(problem.errors).toEqual([
      { detail: "Fix the form", pointer: "#" },
      { detail: "Enter a valid email", pointer: "#/members/0/email" },
      { detail: "Odd key", pointer: "#/a~1b" },
    ]);
  });

  it("is sent as application/problem+json", async () => {
    const response = problemResponse(failure("rate_limited"));
    expect(response.status).toBe(429);
    expect(response.headers.get("Content-Type")).toBe(PROBLEM_CONTENT_TYPE);
    expect(await response.json()).toMatchObject({ code: "rate_limited" });
  });
});
