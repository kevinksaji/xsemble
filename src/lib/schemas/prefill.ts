import { z } from "zod";

import { cellValueSchema } from "@/lib/domain/worksheet";

/** 2.7 — pre-fill rows built in the browser; the server re-checks them against the fields (`checkPrefillRows`). */
export const prefillRowsSchema = z
  .array(
    z.object({
      project: z.string().trim().max(500),
      values: z.record(z.string(), cellValueSchema),
    }),
  )
  .min(1, "The file has no rows")
  .max(5_000);
