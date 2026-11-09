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
  getTemplate,
  templateNameTaken,
  updateTemplate,
} from "@/repositories/templates";

/** 1.2 / 1.4 / 1.5 / 1.6 — save a new template or an edit. */
export const saveTemplateAction = defineAction(
  { name: "templates.save", auth: requirePmo, input: saveTemplateSchema },
  async (
    { templateId, expectedVersion, name, fields, basedOnTemplateId },
    { user },
  ) => {
    if (await templateNameTaken(name, templateId))
      return failure("template_name_taken", { field: "name" });

    if (templateId) {
      // The editor always sends the version it loaded; without it the save can't be checked.
      if (!expectedVersion) return failure("invalid_input");
      const updated = await updateTemplate(actorOf(user), templateId, {
        name,
        fields,
        expectedVersion,
      });
      if (!updated.ok) return updated;
      revalidatePath("/templates");
      return ok({ id: templateId, version: updated.version });
    }

    const basedOn = basedOnTemplateId
      ? await getTemplate(basedOnTemplateId)
      : null;
    if (basedOnTemplateId && !basedOn)
      return failure("source_template_deleted");
    const created = await createTemplate(actorOf(user), {
      name,
      fields,
      basedOn: basedOn ? { id: basedOn.id, name: basedOn.name } : null,
    });
    revalidatePath("/templates");
    return ok({ ...created, version: 1 });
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
