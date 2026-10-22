import { z } from "zod";

/**
 * Shared by the account dialog (client validation) and `createAccountAction` (server). A new
 * person (`personId` null) needs a name and an email, which is how they sign in; activating a
 * people-directory entry uses the email that person already has.
 */
export const accountFormSchema = z
  .object({
    personId: z.uuid().nullable(),
    name: z.string().trim().max(200),
    email: z.string().trim(),
    department: z.string().trim().max(200),
    isPmo: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.personId !== null) return;
    if (v.name.length === 0)
      ctx.addIssue({ code: "custom", path: ["name"], message: "Enter a name" });
    if (!z.email().safeParse(v.email).success)
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "Enter a valid email",
      });
  });

export type AccountFormValues = z.input<typeof accountFormSchema>;
