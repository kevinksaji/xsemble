import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { errorMessages, schemaProblems, setServerErrors } from "./forms";

describe("errorMessages", () => {
  it("flattens nested, array and root errors in order without repeats", () => {
    const errors = {
      name: { type: "too_small", message: "Enter a name", ref: { name: "x" } },
      fields: [
        undefined,
        {
          name: { type: "custom", message: "Column 2 needs a name" },
          options: { type: "custom", message: "Enter a name" },
        },
      ],
      members: { root: { type: "too_small", message: "Add one" } },
      root: { server: { type: "server", message: "Version conflict" } },
    };
    expect(errorMessages(errors)).toEqual([
      "Enter a name",
      "Column 2 needs a name",
      "Add one",
      "Version conflict",
    ]);
  });

  it("returns nothing for no errors", () => {
    expect(errorMessages({})).toEqual([]);
    expect(errorMessages(undefined)).toEqual([]);
  });
});

describe("schemaProblems", () => {
  const schema = z.object({
    a: z.string().min(1, "Need a"),
    b: z.string().min(1, "Need a"),
    c: z.number({ error: "Need c" }),
  });

  it("is empty for valid values", () => {
    expect(schemaProblems(schema, { a: "x", b: "y", c: 1 })).toEqual([]);
  });

  it("lists distinct messages", () => {
    expect(schemaProblems(schema, { a: "", b: "" })).toEqual([
      "Need a",
      "Need c",
    ]);
  });
});

describe("setServerErrors", () => {
  it("puts field errors on their paths", () => {
    const setError = vi.fn();
    setServerErrors(setError, {
      ok: false,
      error: "Group names must be unique",
      fieldErrors: { name: "Taken", "members.0.project": "Needs a project" },
    });
    expect(setError.mock.calls).toEqual([
      ["name", { type: "server", message: "Taken" }],
      ["members.0.project", { type: "server", message: "Needs a project" }],
    ]);
  });

  it("falls back to a root error when no field is named", () => {
    const setError = vi.fn();
    setServerErrors(setError, {
      ok: false,
      error: "Someone else saved first",
      fieldErrors: { _: "Someone else saved first" },
    });
    expect(setError.mock.calls).toEqual([
      ["root.server", { type: "server", message: "Someone else saved first" }],
    ]);
  });
});
