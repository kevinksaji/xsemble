"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { actorOf, requirePmo } from "@/lib/auth/dal";
import { defineAction } from "@/lib/define-action";
import { templateFieldsSchema } from "@/lib/domain/fields";
import { prefillFromSheet } from "@/lib/domain/prefill-rows";
import { failure, fromZodError, ok } from "@/lib/errors/result";
import { launchRequestSchema } from "@/lib/schemas/requests";
import { readSheetUpload } from "@/lib/spreadsheet";
import { deleteUploads } from "@/lib/storage";
import { addOfficers, launchRequest } from "@/repositories/launch";
import { deleteRequest } from "@/repositories/requests";

/** 2.1 / 2.2 — launch after preview & confirmation; a new template is saved with the request. */
export const launchRequestAction = defineAction(
  { name: "requests.launch", auth: requirePmo, input: launchRequestSchema },
  async (launch, { user }) => {
    const result = await launchRequest(actorOf(user), launch);
    if (!result.ok) return result;
    revalidatePath("/requests");
    if (launch.template.kind === "new") revalidatePath("/templates");
    return ok({ ref: result.ref });
  },
);

/** 2.1 — add more of the request's own group after launch, before the deadline. */
export const addOfficersAction = defineAction(
  {
    name: "requests.add_officers",
    auth: requirePmo,
    input: z.object({
      requestId: z.uuid(),
      ref: z.string().max(40),
      memberIds: z.array(z.uuid()).min(1).max(2_000),
    }),
  },
  async ({ requestId, ref, memberIds }, { user }) => {
    const result = await addOfficers(actorOf(user), requestId, memberIds);
    if (!result.ok) return result;
    revalidatePath(`/requests/${ref}`);
    return ok({ added: result.added });
  },
);

/** 2.12 — delete a request and everything launched for it, after a confirmation in the UI. */
export const deleteRequestAction = defineAction(
  {
    name: "requests.delete",
    auth: requirePmo,
    input: z.string().regex(/^req_[a-z0-9]+$/),
  },
  async (ref, { user }) => {
    const deleted = await deleteRequest(actorOf(user), ref);
    if (!deleted.ok) return deleted;
    // The rows are gone (committed); the stored files are removed after, best effort.
    await deleteUploads(deleted.storageKeys);
    revalidatePath("/requests");
    return ok();
  },
);

/**
 * 2.7 — reads an uploaded .xlsx/.csv against the template's fields (sent as JSON beside the file,
 * since the template may not be saved yet). A file with problems comes back whole with its
 * problem list, to show before anything is used.
 */
export const parsePrefillAction = defineAction(
  {
    name: "requests.parse_prefill",
    auth: requirePmo,
    input: z.instanceof(FormData),
  },
  async (formData) => {
    let fields: unknown;
    try {
      fields = JSON.parse(String(formData.get("fields")));
    } catch {
      // The browser always sends valid JSON here; anything else is a broken request.
      return failure("invalid_input");
    }
    const parsedFields = templateFieldsSchema.safeParse(fields);
    if (!parsedFields.success) return fromZodError(parsedFields.error);
    const sheet = await readSheetUpload(formData);
    if (!sheet.ok) return sheet;
    return ok({
      fileName: sheet.data.fileName,
      ...prefillFromSheet(parsedFields.data, sheet.data),
    });
  },
);
