import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { errorMessage } from "./errors/catalog";
import { failure } from "./errors/result";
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
  it("puts field errors on their paths, joining a field's messages", () => {
    const setError = vi.fn();
    setServerErrors(
      setError,
      failure("group_name_taken", {
        field: "name",
        fieldErrors: {
          "members.0.email": ["Enter a valid email.", "Use a work email."],
        },
      }),
    );
    expect(setError.mock.calls).toEqual([
      [
        "members.0.email",
        { type: "server", message: "Enter a valid email. Use a work email." },
      ],
      ["name", { type: "server", message: errorMessage("group_name_taken") }],
    ]);
  });

  it("falls back to a root error when no field is named", () => {
    const setError = vi.fn();
    setServerErrors(setError, failure("template_stale"));
    expect(setError.mock.calls).toEqual([
      [
        "root.server",
        { type: "server", message: errorMessage("template_stale") },
      ],
    ]);
  });

  it("puts whole-form problems at the root, after the summary", () => {
    const setError = vi.fn();
    setServerErrors(
      setError,
      failure("prefill_rejected", {
        params: { source: "budget.xlsx" },
        fieldErrors: { "": ["Row 2 has no PMC.", "Row 3 has no PMC."] },
      }),
    );
    expect(setError.mock.calls.map(([path, e]) => [path, e.message])).toEqual([
      [
        "root.server",
        errorMessage("prefill_rejected", { source: "budget.xlsx" }),
      ],
      ["root.server1", "Row 2 has no PMC."],
      ["root.server2", "Row 3 has no PMC."],
    ]);
  });
});
