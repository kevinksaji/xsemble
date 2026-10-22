import { z } from "zod";

import { projectKey } from "@/lib/domain/project";

const text = (max: number) => z.string().trim().max(max);
const nullableText = (max: number) =>
  text(max)
    .nullish()
    .transform((v) => v || null);

const isEmail = (value: string | null | undefined) =>
  z.email().safeParse(value ?? "").success;

/**
 * 2.3 — one row of the group dialog. A person is identified by email: `personId` null
 * means a new person, typed in or uploaded, who needs a name and an email, and so does a new
 * approver. Display-only fields of existing people are ignored on save. Every member is an
 * officer on one project with one approver (2.3), who can't be themselves.
 */
const groupMemberSchema = z
  .object({
    personId: z.uuid().nullable(),
    name: text(200),
    email: nullableText(320),
    department: nullableText(200),
    project: text(300).min(1, "Each member needs a project"),
    approverPersonId: z.uuid().nullable(),
    approverName: nullableText(200),
    approverEmail: nullableText(320),
  })
  .superRefine((m, ctx) => {
    const who = m.name || "A member";
    const forProject = m.project || "their project";
    if (!m.approverPersonId && !m.approverName)
      ctx.addIssue({
        code: "custom",
        path: ["approverName"],
        message: `${who} needs an approver for ${forProject}`,
      });
    if (!m.approverPersonId && m.approverName && !isEmail(m.approverEmail))
      ctx.addIssue({
        code: "custom",
        path: ["approverEmail"],
        message: `Enter a valid email for the approver of ${forProject}`,
      });
    const sameEmail =
      Boolean(m.email) &&
      m.approverEmail?.toLowerCase() === m.email?.toLowerCase();
    if (
      (m.personId && m.approverPersonId === m.personId) ||
      (!m.personId && sameEmail)
    )
      ctx.addIssue({
        code: "custom",
        path: ["approverName"],
        message: `${who} can't be their own approver for ${forProject}`,
      });
    if (m.personId) return;
    if (!m.name)
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: "Each member needs a name",
      });
    if (!isEmail(m.email))
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: `Enter a valid email for ${m.name || "each member"}`,
      });
  });

/** 2.3 / 2.11 — a group as the dialog sends it, to create one or to replace an existing one. */
export const groupSchema = z.object({
  name: text(120).min(1, "Enter a group name"),
  description: nullableText(300),
  members: z
    .array(groupMemberSchema)
    .min(1, "Add at least one officer")
    .max(1_000)
    // 2.3 — each project has one officer in a group.
    .superRefine((members, ctx) => {
      const uses = new Map<string, number>();
      for (const m of members)
        uses.set(
          projectKey(m.project),
          (uses.get(projectKey(m.project)) ?? 0) + 1,
        );
      members.forEach((m, index) => {
        if (projectKey(m.project) && uses.get(projectKey(m.project))! > 1)
          ctx.addIssue({
            code: "custom",
            path: [index, "project"],
            message: `${m.project} is already assigned. Each project has one officer`,
          });
      });
    }),
});

export type GroupMemberDraft = z.input<typeof groupMemberSchema>;
export type GroupFormValues = z.input<typeof groupSchema>;
export type GroupFormOutput = z.output<typeof groupSchema>;
