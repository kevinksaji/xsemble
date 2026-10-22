import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/dal";
import { attachmentHeader, openUpload } from "@/lib/storage";
import { getUploadedFile } from "@/repositories/files";
import { canView } from "@/repositories/submissions";

/** Download a File Upload cell: the worksheet's officer, its AO, or any PMO. */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/files/[id]">,
) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Sign in again" }, { status: 401 });
  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success)
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  const file = await getUploadedFile(id.data);
  if (!file || !canView(file, user))
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  const opened = await openUpload(file.storageKey);
  if (!opened)
    return NextResponse.json(
      { error: "File missing from storage" },
      { status: 410 },
    );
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
}
