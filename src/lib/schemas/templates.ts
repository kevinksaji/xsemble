import { z } from "zod";

import {
  FIELD_TYPES,
  fieldRuleIssues,
  templateFieldsSchema,
} from "@/lib/domain/fields";
import { PMC_COLUMN } from "@/lib/domain/officer";

const templateNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a template name")
  .max(120, "Use at most 120 characters");

/** 1.2 / 1.3 — the template editor form; `saveTemplateSchema` extends it for the Server Action. */
export const templateFormSchema = z.object({
  name: templateNameSchema,
  fields: templateFieldsSchema,
});

export type TemplateFormValues = z.input<typeof templateFormSchema>;
export type TemplateFormOutput = z.output<typeof templateFormSchema>;

/** 1.2 / 1.4 / 1.5 / 1.6 — a new template, a copy of another, or an edit. */
export const saveTemplateSchema = templateFormSchema.extend({
  templateId: z.uuid().optional(),
  /** The template's hidden revision when the editor loaded it (optimistic locking). */
  expectedRevision: z.number().int().positive().optional(),
});

const columnMappingSchema = z.object({
  index: z.number().int().nonnegative(),
  include: z.boolean(),
  name: z.string(),
  type: z.enum(FIELD_TYPES),
  required: z.boolean(),
  options: z.array(z.string()),
});

/**
 * 2.6 — the Excel import mapping. The first column is the PMC, never a field; the included
 * columns after it must pass the same `fieldRuleIssues` as a saved template, labelled by their
 * spreadsheet column.
 */
export const importMappingSchema = z
  .object({ mappings: z.array(columnMappingSchema) })
  .superRefine(({ mappings }, ctx) => {
    const included = mappings
      .map((mapping, at) => ({ mapping, at }))
      .filter(({ mapping }) => mapping.include && mapping.index !== PMC_COLUMN);
    if (included.length === 0)
      ctx.addIssue({
        code: "custom",
        path: ["mappings"],
        message: "Include at least one column as a field",
      });
    const issues = fieldRuleIssues(
      included.map(({ mapping }) => mapping),
      (i) => included[i].mapping.index + 1,
    );
    for (const { index, key, message } of issues)
      ctx.addIssue({
        code: "custom",
        path: ["mappings", included[index].at, key],
        message,
      });
  });

export type ImportMappingValues = z.infer<typeof importMappingSchema>;
