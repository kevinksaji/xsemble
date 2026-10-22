"use server";

import { revalidatePath } from "next/cache";

import { type ActionResult, fail, ok, zodFail } from "@/lib/action-result";
import { actorOf, requirePmo } from "@/lib/auth/dal";
import type { SheetData } from "@/lib/domain/excel-import";
import { saveTemplateSchema } from "@/lib/schemas/templates";
import { readSheetUpload } from "@/lib/spreadsheet";
import {
  createTemplate,
  getTemplate,
  templateNameTaken,
  updateTemplate,
} from "@/repositories/templates";

/** 1.2 / 1.4 / 1.5 / 1.6 — save a new template or an edit. */
export async function saveTemplateAction(
  input: unknown,
): Promise<ActionResult<{ id: string; version: number }>> {
  const user = await requirePmo();
  const parsed = saveTemplateSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { templateId, expectedVersion, name, fields, basedOnTemplateId } =
    parsed.data;

  if (await templateNameTaken(name, templateId))
    return fail("A template with this name already exists", {
      name: "Template names must be unique",
    });

  if (templateId) {
    if (!expectedVersion) return fail("Missing template version");
    const result = await updateTemplate(actorOf(user), templateId, {
      name,
      fields,
      expectedVersion,
    });
    if (!result.ok)
      return fail(
        result.reason === "stale"
          ? "Someone else saved this template while you were editing. Reload to see their changes."
          : "Template not found",
      );
    revalidatePath("/templates");
    return ok({ id: templateId, version: result.version });
  }

  const basedOn = basedOnTemplateId
    ? await getTemplate(basedOnTemplateId)
    : null;
  if (basedOnTemplateId && !basedOn)
    return fail("The source template no longer exists");
  const created = await createTemplate(actorOf(user), {
    name,
    fields,
    basedOn: basedOn ? { id: basedOn.id, name: basedOn.name } : null,
  });
  revalidatePath("/templates");
  return ok({ ...created, version: 1 });
}

/** 2.6 — read an uploaded .xlsx/.csv; column detection and mapping happen in the editor. */
export async function parseSpreadsheetAction(
  formData: FormData,
): Promise<ActionResult<SheetData & { fileName: string }>> {
  await requirePmo();
  return readSheetUpload(formData);
}
