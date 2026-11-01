import { z } from "zod";

const text = (max: number) => z.string().trim().max(max);
const nullableText = (max: number) =>
  text(max)
    .nullish()
    .transform((v) => v || null);

const isEmail = (value: string | null | undefined) =>
  z.email().safeParse(value ?? "").success;

/**
 * 2.3 — one row of the group dialog: an officer (PMC). A person is identified by email: `personId`
 * null means a new person, typed in or uploaded, who needs a name and an email. Display-only fields
 * of existing people are ignored on save. Officers choose their own project and Approving Officer
 * on their worksheet (3.4), so a member is just the person.
 */
const groupMemberSchema = z
  .object({
    personId: z.uuid().nullable(),
    name: text(200),
    email: nullableText(320),
    department: nullableText(200),
  })
  .superRefine((m, ctx) => {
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
    // 2.3 — each officer is in a group once (a person is their id, or a new one's email).
    .superRefine((members, ctx) => {
      const who = (m: (typeof members)[number]) =>
        m.personId ?? `email:${m.email?.toLowerCase() ?? ""}`;
      const seen = new Set<string>();
      members.forEach((m, index) => {
        const key = who(m);
        if (key === "email:") return;
        if (seen.has(key))
          ctx.addIssue({
            code: "custom",
            path: [index, "name"],
            message: `${m.name || "This person"} is already in the group`,
          });
        seen.add(key);
      });
    }),
});

export type GroupMemberDraft = z.input<typeof groupMemberSchema>;
export type GroupFormValues = z.input<typeof groupSchema>;
export type GroupFormOutput = z.output<typeof groupSchema>;
