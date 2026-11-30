import { z } from "zod";

import { approvalLevelsSchema } from "@/lib/domain/approval-levels";
import { sgtToday } from "@/lib/domain/deadline";

import { prefillRowsSchema } from "./prefill";
import { templateFormSchema } from "./templates";

/** 2.1 — a calendar date (closing 23:59 SGT) that isn't already past. */
const deadlineDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a deadline date")
  .refine(
    (d) => d >= sgtToday(),
    "The deadline cannot be in the past. Choose today or a later date.",
  );

const requestDetails = {
  name: z.string().trim().min(1, "Enter an exercise name").max(200),
  description: z
    .string()
    .trim()
    .max(2_000)
    .nullish()
    .transform((v) => v || null),
  deadlineDate: deadlineDateSchema,
  /** 2.1 — who approves each worksheet, in order, before it reaches the PMO. */
  approvalLevels: approvalLevelsSchema,
};

/** 2.1 — the request's own details: name, description, deadline and approval levels. */
const launchDetailsSchema = z.object(requestDetails);

/** 2.1 / 2.2 / 2.3 — the whole launch form: the details, one group, and the members of it who receive the request. */
export const launchFormSchema = launchDetailsSchema.extend({
  groupId: z.uuid("Choose a group"),
  memberIds: z.array(z.string()).min(1, "Select at least one recipient"),
});

export type LaunchFormValues = z.input<typeof launchFormSchema>;
export type LaunchFormOutput = z.output<typeof launchFormSchema>;

/** 2.1 — the template a request is launched with: a saved one, or a new one made in the same step. */
const launchTemplateSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("existing"), templateId: z.uuid() }),
  z.object({
    kind: z.literal("new"),
    ...templateFormSchema.shape,
    /** 2.10 — the template this one was copied from, so its earlier requests can pre-fill. Not stored. */
    copiedFromTemplateId: z.uuid().nullish(),
  }),
]);

/** 2.7 / 2.10 — where a request's starting values come from. */
const launchPrefillSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("excel"),
    fileName: z.string().trim().min(1).max(255),
    rows: prefillRowsSchema,
  }),
  /** 2.10 — an earlier request on the same template, or on the one a new template copies. */
  z.object({ kind: z.literal("request"), requestId: z.uuid() }),
]);

/** 2.1 — officers added to a launched request: the chosen members of its own group. */
export const addOfficersSchema = z.object({
  requestId: z.uuid(),
  ref: z.string().max(40),
  memberIds: z
    .array(z.uuid())
    .min(1, "Select at least one officer to add")
    .max(2_000),
});

/**
 * 2.1 / 2.2 — what the Server Action launches. Recipients are named by group-member id only: the
 * server looks up each one's officer in the group, never trusting the client. Each officer chooses
 * their worksheet's project and an approver for each level later (3.4).
 */
export const launchRequestSchema = z.object({
  ...requestDetails,
  groupId: z.uuid(),
  memberIds: z
    .array(z.uuid())
    .min(1, "Select at least one recipient")
    .max(2_000),
  template: launchTemplateSchema,
  prefill: launchPrefillSchema.nullable(),
});
