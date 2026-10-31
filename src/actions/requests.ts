"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { type ActionResult, fail, ok, zodFail } from "@/lib/action-result";
import { actorOf, requirePmo } from "@/lib/auth/dal";
import { templateFieldsSchema } from "@/lib/domain/fields";
import { prefillFromSheet, type PrefillSheet } from "@/lib/domain/prefill-rows";
import { launchRequestSchema } from "@/lib/schemas/requests";
import { readSheetUpload } from "@/lib/spreadsheet";
import { deleteUploads } from "@/lib/storage";
import { addOfficers, launchRequest } from "@/repositories/launch";
import { deleteRequest } from "@/repositories/requests";

/** 2.1 / 2.2 — launch after preview & confirmation; a new template is saved with the request. */
export async function launchRequestAction(
  input: unknown,
): Promise<ActionResult<{ ref: string }>> {
  const user = await requirePmo();
  const parsed = launchRequestSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const result = await launchRequest(actorOf(user), parsed.data);
  if (!result.ok) return fail(result.reason);
  revalidatePath("/requests");
  if (parsed.data.template.kind === "new") revalidatePath("/templates");
  return ok({ ref: result.ref });
}

/** 2.1 — add more of the request's own group after launch, before the deadline. */
export async function addOfficersAction(
  input: unknown,
): Promise<ActionResult<{ added: number }>> {
  const user = await requirePmo();
  const parsed = z
    .object({
      requestId: z.uuid(),
      ref: z.string().max(40),
      memberIds: z.array(z.uuid()).min(1).max(2_000),
    })
    .safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const result = await addOfficers(
    actorOf(user),
    parsed.data.requestId,
    parsed.data.memberIds,
  );
  if (!result.ok) return fail(result.reason);
  revalidatePath(`/requests/${parsed.data.ref}`);
  return ok({ added: result.added });
}

/** 2.12 — delete a request and everything launched for it, after a confirmation in the UI. */
export async function deleteRequestAction(ref: string): Promise<ActionResult> {
  const user = await requirePmo();
  const parsed = z
    .string()
    .regex(/^req_[a-z0-9]+$/)
    .safeParse(ref);
  if (!parsed.success) return fail("Request not found");
  const deleted = await deleteRequest(actorOf(user), parsed.data);
  if (!deleted.ok) return fail(deleted.reason);
  await deleteUploads(deleted.storageKeys);
  revalidatePath("/requests");
  return ok();
}

/**
 * 2.7 — reads an uploaded .xlsx/.csv against the template's fields (sent as JSON beside the file,
 * since the template may not be saved yet). A file with problems comes back whole with its
 * problem list, to show before anything is used.
 */
export async function parsePrefillAction(
  formData: FormData,
): Promise<ActionResult<PrefillSheet & { fileName: string }>> {
  await requirePmo();
  let fields: unknown;
  try {
    fields = JSON.parse(String(formData.get("fields")));
  } catch {
    return fail("The template's fields couldn't be read");
  }
  const parsedFields = templateFieldsSchema.safeParse(fields);
  if (!parsedFields.success) return zodFail(parsedFields.error);
  const sheet = await readSheetUpload(formData);
  if (!sheet.ok) return sheet;
  return ok({
    fileName: sheet.data.fileName,
    ...prefillFromSheet(parsedFields.data, sheet.data),
  });
}
