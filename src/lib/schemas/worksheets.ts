import { z } from "zod";

import { worksheetValuesSchema } from "@/lib/domain/worksheet";

const submissionId = z.uuid();
/** The revision the write started from; a newer one means another tab changed it. */
const revision = z.number().int().min(0);

/** 3.2 / 4.2 — the values, autosaved by whoever holds the worksheet. */
export const saveValuesSchema = z.object({
  submissionId,
  values: worksheetValuesSchema,
  revision,
});

/**
 * 3.4 — the officer's project and the approver chosen for each level (`null`: not chosen yet),
 * saved with the draft; both may still be incomplete until submitting.
 */
export const saveDetailsSchema = z.object({
  submissionId,
  project: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .transform((v) => v || null),
  chain: z.array(z.uuid().nullable()).max(10),
  revision,
});

/** 3.4 / 3.6 — submit the worksheet as saved. */
export const submitWorksheetSchema = z.object({ submissionId, revision });

/** 4.3 / 4.4 — the deciding approver's decision; a return needs its reason. */
export const decideSchema = z.object({
  submissionId,
  decision: z.enum(["return", "approve"]),
  remark: z.string().trim().max(5_000).nullable(),
});

const remarkBody = z.string().trim().min(1, "Write a remark first.").max(5_000);

/** 3.3 / 4.3 — a new remark in the worksheet's thread. */
export const addRemarkSchema = z.object({ submissionId, body: remarkBody });

/** 3.3 — edit a remark, or delete it with `body: null`. */
export const updateRemarkSchema = z.object({
  remarkId: z.uuid(),
  body: remarkBody.nullable(),
});
