import { z } from "zod";

/** 1.3 — the five supported field types. */
export const FIELD_TYPES = [
  "text",
  "number",
  "currency",
  "date",
  "dropdown",
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: "Text",
  number: "Number",
  currency: "Currency",
  date: "Date",
  dropdown: "Dropdown",
};

/** Field types whose values are stored as numbers, shown right-aligned. */
export function isNumericType(type: FieldType): boolean {
  return type === "number" || type === "currency";
}

export const MAX_FIELD_NAME_LENGTH = 120;
/** 1.2 — the most options a Dropdown field holds, and the longest one. */
export const MAX_DROPDOWN_OPTIONS = 200;
export const MAX_OPTION_LENGTH = 200;

type FieldDraft = { name: string; type: FieldType; options: string[] };

export type FieldRuleIssue = {
  index: number;
  key: "name" | "options";
  message: string;
};

/**
 * 1.2 / 1.3 — the rules every list of fields obeys: each is named (at most 120 characters),
 * names are unique ignoring case, and every Dropdown has distinct options. Shared by the
 * template schema and the Excel import mapping so both report the same messages.
 * `columnNumber` labels a field by its column, which differs from its list position when
 * import columns are excluded.
 */
export function fieldRuleIssues(
  fields: FieldDraft[],
  columnNumber: (index: number) => number = (index) => index + 1,
): FieldRuleIssue[] {
  const issues: FieldRuleIssue[] = [];
  const seen = new Set<string>();
  fields.forEach((field, index) => {
    const name = field.name.trim();
    const column = `Column ${columnNumber(index)}`;
    const issue = (key: FieldRuleIssue["key"], message: string) =>
      issues.push({ index, key, message });
    if (!name) issue("name", `${column} needs a name`);
    else if (name.length > MAX_FIELD_NAME_LENGTH)
      issue(
        "name",
        `${column} name is too long (max ${MAX_FIELD_NAME_LENGTH} characters)`,
      );
    else if (seen.has(name.toLowerCase()))
      issue("name", `Duplicate field name "${name}"`);
    seen.add(name.toLowerCase());
    if (field.type !== "dropdown") return;
    const label = name || column;
    if (field.options.length === 0)
      issue("options", `Dropdown "${label}" needs at least one option`);
    else if (
      new Set(field.options.map((o) => o.toLowerCase())).size !==
      field.options.length
    )
      issue("options", `Dropdown "${label}" has duplicate options`);
  });
  return issues;
}

const templateFieldSchema = z
  .object({
    id: z.string().min(1).max(64),
    name: z.string().trim(),
    type: z.enum(FIELD_TYPES),
    required: z.boolean(),
    options: z
      .array(z.string().trim().min(1).max(MAX_OPTION_LENGTH))
      .max(MAX_DROPDOWN_OPTIONS),
  })
  // Only Dropdowns keep their values.
  .transform((f) => (f.type === "dropdown" ? f : { ...f, options: [] }));

export type TemplateField = z.infer<typeof templateFieldSchema>;

/** 1.2 / 1.3 — a savable template has at least one field, and the fields pass `fieldRuleIssues`. */
export const templateFieldsSchema = z
  .array(templateFieldSchema)
  .min(1, "Add at least one field")
  .max(100)
  .superRefine((fields, ctx) => {
    for (const { index, key, message } of fieldRuleIssues(fields))
      ctx.addIssue({ code: "custom", path: [index, key], message });
  });

/** Parse the "A, B, C" dropdown-values input from the Column settings tab. */
export function parseOptionsInput(input: string): string[] {
  const out: string[] = [];
  for (const raw of input.split(",")) {
    const value = raw.trim();
    if (value && !out.some((o) => o.toLowerCase() === value.toLowerCase()))
      out.push(value);
  }
  return out;
}

export function newFieldId(): string {
  return `f_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

export function blankField(name = ""): TemplateField {
  return { id: newFieldId(), name, type: "text", required: false, options: [] };
}

/** 1.4 / 1.6 — a copy keeps names, types, required flags, options and order but gets fresh ids. */
export function copyFields(fields: TemplateField[]): TemplateField[] {
  return fields.map((f) => ({
    ...f,
    id: newFieldId(),
    options: [...f.options],
  }));
}

/**
 * 1.2 / 2.1 — whether a template name is already used: names are unique ignoring case and the
 * spaces around them, as the database's `lower(name)` index and `templateNameTaken` check.
 */
export function isTemplateNameTaken(
  name: string,
  existingNames: string[],
): boolean {
  const key = name.trim().toLowerCase();
  return (
    key !== "" && existingNames.some((n) => n.trim().toLowerCase() === key)
  );
}

/** 1.6 — distinguishable default name for a copy: "X (copy)", "X (copy 2)", … */
export function copyName(name: string, existingNames: string[]): string {
  const taken = new Set(existingNames.map((n) => n.toLowerCase()));
  let candidate = `${name} (copy)`;
  for (let i = 2; taken.has(candidate.toLowerCase()); i++)
    candidate = `${name} (copy ${i})`;
  return candidate;
}
