import { describe, expect, it } from "vitest";
import type { z } from "zod";

import { dateFromDaysFromToday } from "@/lib/domain/deadline";
import type { TemplateField } from "@/lib/domain/fields";
import { errorMessage } from "@/lib/errors/catalog";
import { schemaProblems } from "@/lib/forms";

import { accountFormSchema } from "./accounts";
import { type GroupMemberDraft, groupSchema } from "./groups";
import { launchFormSchema, launchRequestSchema } from "./requests";
import {
  importMappingSchema,
  type ImportMappingValues,
  saveTemplateSchema,
  templateFormSchema,
} from "./templates";
import { approveManySchema, MAX_BULK_APPROVE } from "./worksheets";

const uuid = () => crypto.randomUUID();

/** Forms send parsed values to Server Actions that parse them again, so output must re-parse. */
function expectIdempotent(schema: z.ZodType, input: unknown) {
  const once = schema.parse(input);
  expect(schema.parse(once)).toEqual(once);
}

const field = (over: Partial<TemplateField> = {}): TemplateField => ({
  id: uuid(),
  name: "Metric",
  type: "text",
  required: false,
  options: [],
  ...over,
});

describe("template form (1.2 / 1.3)", () => {
  it("requires a name and trims it", () => {
    expect(
      schemaProblems(templateFormSchema, { name: " ", fields: [field()] }),
    ).toEqual(["Enter a template name"]);
    expect(
      templateFormSchema.parse({ name: "  Q4  ", fields: [field()] }).name,
    ).toBe("Q4");
  });

  it("reports field problems at the field's path", () => {
    const r = templateFormSchema.safeParse({
      name: "Q4",
      fields: [field(), field({ name: "metric" })],
    });
    expect(r.error?.issues[0].path).toEqual(["fields", 1, "name"]);
  });

  it("is idempotent and accepted by the save action schema", () => {
    const input = { name: " Q4 ", fields: [field({ options: ["x"] })] };
    expectIdempotent(templateFormSchema, input);
    const parsed = templateFormSchema.parse(input);
    expect(
      saveTemplateSchema.safeParse({ ...parsed, templateId: uuid() }).success,
    ).toBe(true);
  });
});

describe("Excel import mapping (2.6)", () => {
  const mapping = (
    index: number,
    over: Partial<ImportMappingValues["mappings"][number]> = {},
  ) => ({
    index,
    include: true,
    name: `Col ${index}`,
    type: "text" as const,
    required: false,
    options: [],
    ...over,
  });

  it("accepts a valid mapping", () => {
    expect(
      importMappingSchema.safeParse({
        mappings: [mapping(0, { name: "PMC" }), mapping(1)],
      }).success,
    ).toBe(true);
  });

  it("needs at least one included column besides the first, which is the PMC", () => {
    expect(
      schemaProblems(importMappingSchema, {
        mappings: [mapping(0), mapping(1, { include: false })],
      }),
    ).toEqual(["Include at least one column as a field"]);
  });

  it("uses the template field rules, labelled by spreadsheet column", () => {
    const r = importMappingSchema.safeParse({
      mappings: [
        mapping(0, { name: "" }), // PMC column: not a field, not checked
        mapping(1, { include: false, name: "" }), // excluded: not checked
        mapping(2, { name: "Trend", type: "dropdown" }),
        mapping(3, { name: "" }),
        mapping(4, { name: "trend" }),
      ],
    });
    expect(r.error?.issues.map((i) => [i.path, i.message])).toEqual([
      [
        ["mappings", 2, "options"],
        'Dropdown "Trend" needs at least one option',
      ],
      [["mappings", 3, "name"], "Column 4 needs a name"],
      [["mappings", 4, "name"], 'Duplicate field name "trend"'],
    ]);
  });
});

describe("launch form (2.1 / 2.2)", () => {
  const valid = {
    name: "Q4 collection",
    description: "",
    deadlineDate: dateFromDaysFromToday(7),
    approvalLevels: [{ name: "Head" }, { name: "DD" }, { name: "Director" }],
    groupId: uuid(),
    memberIds: ["m1"],
  };

  it("lists what's missing in checklist order", () => {
    expect(
      schemaProblems(launchFormSchema, {
        name: " ",
        description: "",
        deadlineDate: dateFromDaysFromToday(-1),
        approvalLevels: [],
        groupId: "",
        memberIds: [],
      }),
    ).toEqual([
      "Enter an exercise name",
      "The deadline cannot be in the past. Choose today or a later date.",
      "Add at least one approval level",
      "Choose a group",
      "Select at least one recipient",
    ]);
  });

  it("allows today's deadline, turns a blank description into null and trims level names", () => {
    const parsed = launchFormSchema.parse({
      ...valid,
      deadlineDate: dateFromDaysFromToday(0),
      approvalLevels: [{ name: " Head " }],
    });
    expect(parsed.description).toBeNull();
    expect(parsed.approvalLevels).toEqual([{ name: "Head" }]);
  });

  it("is idempotent, and its details are what the launch action accepts", () => {
    expectIdempotent(launchFormSchema, valid);
    const { memberIds: _ids, ...details } = launchFormSchema.parse(valid);
    const base = {
      ...details,
      template: { kind: "existing", templateId: uuid() },
      prefill: null,
    };
    // The action takes member ids from the group; the officer never comes from the browser.
    expect(
      launchRequestSchema.safeParse({ ...base, memberIds: [uuid()] }).success,
    ).toBe(true);
    expect(
      launchRequestSchema.safeParse({ ...base, memberIds: ["m1"] }).success,
    ).toBe(false);
  });

  describe("template and pre-fill", () => {
    const { memberIds: _ids, ...details } = launchFormSchema.parse(valid);
    const base = { ...details, memberIds: [uuid()] };
    const existing = { kind: "existing", templateId: uuid() };
    const created = {
      kind: "new",
      name: "Budget",
      fields: [
        {
          id: "f_1",
          name: "Amount",
          type: "number",
          required: false,
          options: [],
        },
      ],
    };
    const excel = (officers: string[]) => ({
      kind: "excel",
      fileName: "budget.xlsx",
      rows: officers.map((officer) => ({ officer, values: { f_1: 1 } })),
    });
    const parse = (template: unknown, prefill: unknown) =>
      launchRequestSchema.safeParse({ ...base, template, prefill });

    it("takes a saved template, or a new one with the same rules as the editor", () => {
      expect(parse(existing, null).success).toBe(true);
      expect(parse(created, null).success).toBe(true);
      expect(parse({ ...created, name: " " }, null).success).toBe(false);
      expect(parse({ ...created, fields: [] }, null).success).toBe(false);
    });

    it("takes Excel rows with either kind of template", () => {
      expect(parse(existing, excel(["Sarah Tan"])).success).toBe(true);
      expect(parse(created, excel(["Sarah Tan"])).success).toBe(true);
      expect(parse(existing, excel([])).success).toBe(false);
    });

    it("takes an earlier request with either kind of template", () => {
      const request = { kind: "request", requestId: uuid() };
      expect(parse(existing, request).success).toBe(true);
      expect(parse(created, request).success).toBe(true);
    });
  });
});

describe("create group (2.3)", () => {
  const member = (over: Partial<GroupMemberDraft> = {}): GroupMemberDraft => ({
    personId: uuid(),
    name: "Pat Lim",
    email: null,
    department: null,
    ...over,
  });

  it("needs a name and at least one officer", () => {
    expect(schemaProblems(groupSchema, { name: "", members: [] })).toEqual([
      "Enter a group name",
      "Add at least one officer",
    ]);
  });

  it("lists each officer once: an existing person by id, a new one by email", () => {
    const sarah = uuid();
    const r = groupSchema.safeParse({
      name: "Ops",
      members: [
        member({ personId: sarah, name: "Sarah Tan" }),
        member(),
        member({ personId: sarah, name: "Sarah Tan" }),
        member({ personId: null, name: "New", email: "new@example.gov.sg" }),
        member({ personId: null, name: "New", email: " NEW@example.gov.sg" }),
      ],
    });
    expect(r.error?.issues.map((i) => [i.path, i.message])).toEqual([
      [["members", 2, "name"], "Sarah Tan is already in the group"],
      [["members", 4, "name"], "New is already in the group"],
    ]);
  });

  it("checks name and email only for new people, and needs the email", () => {
    const existing = member({ name: "", email: "not-an-email" });
    expect(
      groupSchema.safeParse({ name: "Ops", members: [existing] }).success,
    ).toBe(true);
    expect(
      schemaProblems(groupSchema, {
        name: "Ops",
        members: [member({ personId: null, name: "", email: "nope" })],
      }),
    ).toEqual([
      "Each member needs a name",
      "Enter a valid email for each member",
    ]);
    expect(
      schemaProblems(groupSchema, {
        name: "Ops",
        members: [member({ personId: null, name: "New", email: "" })],
      }),
    ).toEqual(["Enter a valid email for New"]);
  });

  it("normalises blanks to null and is idempotent", () => {
    const input = {
      name: " Ops ",
      members: [
        member({
          personId: null,
          name: "New",
          email: " new@example.gov.sg ",
          department: " ",
        }),
      ],
    };
    const parsed = groupSchema.parse(input);
    expect(parsed.name).toBe("Ops");
    expect(parsed.members[0]).toMatchObject({
      email: "new@example.gov.sg",
      department: null,
    });
    expectIdempotent(groupSchema, input);
  });
});

describe("account form (7.2)", () => {
  const account = {
    personId: null,
    name: "Rahim Osman",
    email: "rahim.osman@example.gov.sg",
    department: "",
    isPmo: false,
  };

  it("needs a name only for a new person", () => {
    expect(schemaProblems(accountFormSchema, { ...account, name: "" })).toEqual(
      ["Enter a name"],
    );
    expect(
      accountFormSchema.safeParse({ ...account, name: "", personId: uuid() })
        .success,
    ).toBe(true);
  });

  it("needs a valid email, which is how the person signs in", () => {
    expect(
      schemaProblems(accountFormSchema, { ...account, email: "" }),
    ).toEqual(["Enter a valid email"]);
    expect(
      schemaProblems(accountFormSchema, { ...account, email: "rahim" }),
    ).toEqual(["Enter a valid email"]);
    expect(
      accountFormSchema.parse({ ...account, email: "  rahim@example.gov.sg " })
        .email,
    ).toBe("rahim@example.gov.sg");
  });
});

describe("approve several (4.4)", () => {
  it("takes 1 to 200 worksheet ids, counting each once", () => {
    const id = uuid();
    expect(
      approveManySchema.parse({ submissionIds: [id, id, uuid()] })
        .submissionIds,
    ).toHaveLength(2);
    expectIdempotent(approveManySchema, { submissionIds: [id] });
    expect(approveManySchema.safeParse({ submissionIds: [] }).success).toBe(
      false,
    );
    expect(
      approveManySchema.safeParse({ submissionIds: ["not-an-id"] }).success,
    ).toBe(false);
    const tooMany = approveManySchema.safeParse({
      submissionIds: Array.from({ length: MAX_BULK_APPROVE + 1 }, uuid),
    });
    expect(tooMany.error?.issues[0].message).toBe(
      errorMessage("too_many_selected", { max: MAX_BULK_APPROVE }),
    );
  });
});
