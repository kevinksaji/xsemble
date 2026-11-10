import { notFound, redirect } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { defineAction, defineFormAction, noAuth } from "./define-action";
import { AppError } from "./errors/app-error";
import { errorMessage } from "./errors/catalog";
import { failure, ok } from "./errors/result";
import { problemFromError } from "./errors/server";
import { logger } from "./logger";

const input = z.object({ name: z.string().trim().min(1, "Enter a name") });
const user = { id: "u1" };

afterEach(() => vi.restoreAllMocks());

describe("defineAction", () => {
  it("checks the caller, parses the input and returns the handler's result", async () => {
    const handler = vi.fn(
      async (data: { name: string }, ctx: { user: object }) =>
        ok({ greeting: `Hi ${data.name}`, user: ctx.user }),
    );
    const action = defineAction(
      { name: "test.greet", auth: async () => user, input },
      handler,
    );
    expect(await action({ name: "  Ann " })).toEqual({
      ok: true,
      data: { greeting: "Hi Ann", user },
    });
    // The handler gets the parsed (trimmed) value.
    expect(handler).toHaveBeenCalledWith({ name: "Ann" }, { user });
  });

  it("returns invalid input as field errors without running the handler", async () => {
    const handler = vi.fn(async () => ok());
    const action = defineAction({ name: "t", auth: noAuth, input }, handler);
    expect(await action({ name: " " })).toEqual({
      ok: false,
      kind: "invalid_input",
      code: "invalid_input",
      message: "Enter a name",
      fieldErrors: { name: ["Enter a name"] },
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("keeps a rule's own message but replaces Zod's technical wording", async () => {
    const action = defineAction(
      {
        name: "t",
        auth: noAuth,
        input: z.object({
          id: z.uuid(),
          name: z.string().min(1, "Enter a name."),
        }),
      },
      async () => ok(),
    );
    const result = await action({ id: "not-a-uuid", name: "" });
    expect(!result.ok && result.fieldErrors).toEqual({
      id: [errorMessage("invalid_input")],
      name: ["Enter a name."],
    });
  });

  it("checks the caller before reading the input", async () => {
    const parse = vi.spyOn(input, "safeParse");
    const action = defineAction(
      {
        name: "t",
        auth: async () => redirect("/login"),
        input,
      },
      async () => ok(),
    );
    await expect(action({ name: "" })).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT"),
    });
    expect(parse).not.toHaveBeenCalled();
  });

  it("passes the handler's returned failures through unchanged", async () => {
    const action = defineAction({ name: "t", auth: noAuth, input }, async () =>
      failure("not_found"),
    );
    expect(await action({ name: "x" })).toEqual(failure("not_found"));
  });

  it("turns a thrown AppError into its failure, without logging an error", async () => {
    const logged = vi.spyOn(logger, "error");
    const action = defineAction(
      { name: "t", auth: noAuth, input },
      async () => {
        throw new AppError("conflict");
      },
    );
    expect(await action({ name: "x" })).toEqual(failure("conflict"));
    expect(logged).not.toHaveBeenCalled();
  });

  it("hides an unexpected error behind a reference and logs the details", async () => {
    const logged = vi.spyOn(logger, "error");
    const boom = new Error("connection refused: postgres://admin:secret@db");
    const action = defineAction(
      { name: "test.boom", auth: noAuth, input },
      async () => {
        throw boom;
      },
    );
    const result = await action({ name: "x" });
    expect(result).toMatchObject({
      ok: false,
      kind: "unexpected",
      code: "unexpected",
      message: errorMessage("unexpected"),
    });
    expect(JSON.stringify(result)).not.toContain("secret");
    const ref = !result.ok && result.ref;
    expect(ref).toMatch(/^\w{5}-\w{5}$/);
    expect(logged).toHaveBeenCalledWith(
      { action: "test.boom", ref, err: boom },
      "Unexpected failure",
    );
  });

  it("lets notFound() and redirect() through to Next.js", async () => {
    const missing = defineAction({ name: "t", auth: noAuth, input }, async () =>
      notFound(),
    );
    await expect(missing({ name: "x" })).rejects.toMatchObject({
      digest: expect.stringContaining("404"),
    });
    const away = defineAction({ name: "t", auth: noAuth, input }, async () =>
      redirect("/elsewhere"),
    );
    await expect(away({ name: "x" })).rejects.toMatchObject({
      digest: expect.stringContaining("/elsewhere"),
    });
  });
});

describe("problemFromError", () => {
  it("answers route handler errors as problem details", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => undefined);
    const response = problemFromError(new Error("disk full"), {
      route: "files.upload",
    });
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body).toMatchObject({ code: "unexpected", status: 500 });
    expect(body.ref).toMatch(/^\w{5}-\w{5}$/);
    expect(JSON.stringify(body)).not.toContain("disk full");

    const refused = problemFromError(new AppError("forbidden"), { route: "r" });
    expect(refused.status).toBe(403);
  });

  it("lets Next.js control flow through", () => {
    let thrown: unknown;
    try {
      notFound();
    } catch (error) {
      thrown = error;
    }
    expect(() => problemFromError(thrown, { route: "r" })).toThrow();
  });
});

describe("defineFormAction", () => {
  const form = (entries: Record<string, string>) => {
    const data = new FormData();
    for (const [k, v] of Object.entries(entries)) data.set(k, v);
    return data;
  };
  const signIn = z.object({
    email: z.string().trim().min(1, "Enter your email."),
    password: z.string().min(1, "Enter your password."),
  });

  it("returns field errors with only the values it may keep, never the password", async () => {
    const action = defineFormAction(
      { name: "t", auth: noAuth, input: signIn, keep: ["email"] },
      async () => undefined,
    );
    expect(
      await action(undefined, form({ email: "ann@x.sg", password: "" })),
    ).toEqual({
      ok: false,
      kind: "invalid_input",
      code: "invalid_input",
      message: "Enter your password.",
      fieldErrors: { password: ["Enter your password."] },
      values: { email: "ann@x.sg" },
    });
  });

  it("returns the handler's refusal with the kept values, and nothing on success", async () => {
    const refused = defineFormAction(
      { name: "t", auth: noAuth, input: signIn, keep: ["email"] },
      async () => failure("sign_in_failed"),
    );
    expect(
      await refused(undefined, form({ email: "ann@x.sg", password: "pw" })),
    ).toEqual({ ...failure("sign_in_failed"), values: { email: "ann@x.sg" } });

    const accepted = defineFormAction(
      { name: "t", auth: noAuth, input: signIn },
      async () => undefined,
    );
    expect(
      await accepted(undefined, form({ email: "a", password: "b" })),
    ).toBeUndefined();
  });

  it("lets a redirect on success through to Next.js", async () => {
    const action = defineFormAction(
      { name: "t", auth: noAuth, input: signIn },
      async () => redirect("/home"),
    );
    await expect(
      action(undefined, form({ email: "a", password: "b" })),
    ).rejects.toMatchObject({ digest: expect.stringContaining("/home") });
  });

  it("hides an unexpected error behind a reference", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => undefined);
    const action = defineFormAction(
      { name: "t", auth: noAuth, input: signIn },
      async () => {
        throw new Error("db password=secret");
      },
    );
    const state = await action(undefined, form({ email: "a", password: "b" }));
    expect(state).toMatchObject({ kind: "unexpected", values: {} });
    expect(state?.ref).toMatch(/^\w{5}-\w{5}$/);
    expect(JSON.stringify(state)).not.toContain("secret");
  });
});
