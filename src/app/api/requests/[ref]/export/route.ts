import { z } from "zod";

import { env } from "@/env";
import { getCurrentUser } from "@/lib/auth/dal";
import { sgtToday } from "@/lib/domain/deadline";
import { problemResponse } from "@/lib/errors/problem";
import { failure } from "@/lib/errors/result";
import { problemFromError } from "@/lib/errors/server";
import { buildMasterSheet } from "@/lib/master-export";
import { buildXlsx } from "@/lib/spreadsheet";
import { attachmentHeader } from "@/lib/storage";
import { getRequestByRef, listMasterRows } from "@/repositories/requests";

/**
 * 2.9 — download the Master Worksheet as `<request>_<yyyymmdd>.xlsx`:
 * the PMC (officer), Project, then the template fields; one line per Approved or Auto-approved
 * worksheet.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/requests/[ref]/export">,
) {
  try {
    const user = await getCurrentUser();
    if (!user) return problemResponse(failure("unauthenticated"));
    if (!user.isPmo) return problemResponse(failure("forbidden"));
    const ref = z
      .string()
      .regex(/^req_[a-z0-9]+$/)
      .safeParse((await ctx.params).ref);
    if (!ref.success) return problemResponse(failure("not_found"));
    const request = await getRequestByRef(ref.data);
    if (!request) return problemResponse(failure("not_found"));

    const rows = await listMasterRows(request.id);
    const sheet = buildMasterSheet(request.fields, rows, env.APP_URL);
    const buffer = await buildXlsx(
      "Master Worksheet",
      sheet.columns,
      sheet.rows,
    );
    const stamp = sgtToday().replaceAll("-", "");
    const base =
      request.name
        .replace(/[^\p{L}\p{N} _-]+/gu, "")
        .trim()
        .replace(/\s+/g, "_") || request.ref;
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": attachmentHeader(`${base}_${stamp}.xlsx`),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return problemFromError(error, { route: "requests.export" });
  }
}
