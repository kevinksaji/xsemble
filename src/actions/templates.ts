"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { actorOf, requirePmo } from "@/lib/auth/dal";
import { defineAction } from "@/lib/define-action";
import { failure, ok } from "@/lib/errors/result";
import { saveTemplateSchema } from "@/lib/schemas/templates";
import { readSheetUpload } from "@/lib/spreadsheet";
import {
  createTemplate,
  deleteTemplate,
  templateNameTaken,
  updateTemplate,
} from "@/repositories/templates";

/** 1.2 / 1.4 / 1.5 / 1.6 — save a new template or an edit. */
export const saveTemplateAction = defineAction(
  { name: "templates.save", auth: requirePmo, input: saveTemplateSchema },
  async ({ templateId, expectedRevision, name, fields }, { user }) => {
    if (await templateNameTaken(name, templateId))
      return failure("template_name_taken", { field: "name" });

    if (templateId) {
      // The editor always sends the revision it loaded; without it the save can't be checked.
      if (!expectedRevision) return failure("invalid_input");
      const updated = await updateTemplate(actorOf(user), templateId, {
        name,
        fields,
        expectedRevision,
      });
      if (!updated.ok) return updated;
      revalidatePath("/templates");
      return ok({ id: templateId, revision: updated.revision });
    }

    const created = await createTemplate(actorOf(user), { name, fields });
    revalidatePath("/templates");
    return ok({ ...created, revision: 1 });
  },
);

/** 1.7 — delete a template, after a confirmation in the UI. Launched requests are unchanged. */
export const deleteTemplateAction = defineAction(
  { name: "templates.delete", auth: requirePmo, input: z.uuid() },
  async (id, { user }) => {
    const deleted = await deleteTemplate(actorOf(user), id);
    if (!deleted.ok) return deleted;
    revalidatePath("/templates");
    return ok();
  },
);

/** 2.6 — read an uploaded .xlsx/.csv; column detection and mapping happen in the editor. */
export const parseSpreadsheetAction = defineAction(
  {
    name: "templates.parse_spreadsheet",
    auth: requirePmo,
    input: z.instanceof(FormData),
  },
  (formData) => readSheetUpload(formData),
);
