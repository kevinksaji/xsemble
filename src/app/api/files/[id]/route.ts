import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/dal";
import { problemResponse } from "@/lib/errors/problem";
import { failure } from "@/lib/errors/result";
import { problemFromError } from "@/lib/errors/server";
import { attachmentHeader, openUpload } from "@/lib/storage";
import { getUploadedFile } from "@/repositories/files";
import { canView } from "@/repositories/submissions";

/**
 * Download a File Upload cell: the worksheet's officer, its AO, or any PMO. Anyone else gets the
 * same "not found" as for a file that doesn't exist, so file ids reveal nothing.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/files/[id]">,
) {
  try {
    const user = await getCurrentUser();
    if (!user) return problemResponse(failure("unauthenticated"));
    const id = z.uuid().safeParse((await ctx.params).id);
    if (!id.success) return problemResponse(failure("not_found"));
    const file = await getUploadedFile(id.data);
    if (!file || !canView(file, user))
      return problemResponse(failure("not_found"));
    const opened = await openUpload(file.storageKey);
    if (!opened) return problemResponse(failure("file_missing"));
    return new Response(opened.stream, {
      headers: {
        // Always a download, never rendered inline — uploaded HTML/SVG must not run in our origin.
        "Content-Type": "application/octet-stream",
        "Content-Disposition": attachmentHeader(file.originalName),
        "Content-Length": String(opened.size),
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return problemFromError(error, { route: "files.download" });
  }
}
