import { head } from "@vercel/blob";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/dal";
import { problemResponse } from "@/lib/errors/problem";
import { failure } from "@/lib/errors/result";
import { problemFromError } from "@/lib/errors/server";
import {
  blobEnabled,
  blobFolder,
  maxUploadBytes,
  safeFileName,
  toBlobKey,
} from "@/lib/storage";
import { canUploadTo, insertUploadedFile } from "@/repositories/files";

const bodySchema = z.object({
  submissionId: z.uuid(),
  pathname: z.string().min(1).max(500),
  name: z.string().min(1).max(500),
});

/** Records a file the browser has already uploaded to Blob into a File Upload cell. */
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return problemResponse(failure("unauthenticated"));
    if (!blobEnabled()) return problemResponse(failure("invalid_input"));

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return problemResponse(failure("invalid_input"));
    const { submissionId, pathname, name } = parsed.data;

    // Only blobs the token route allowed for this worksheet can be attached to it.
    if (!pathname.startsWith(blobFolder(submissionId)))
      return problemResponse(failure("invalid_input"));
    if (!(await canUploadTo(submissionId, user.personId)))
      return problemResponse(failure("worksheet_not_editable"));

    let meta: Awaited<ReturnType<typeof head>>;
    try {
      meta = await head(pathname);
    } catch {
      return problemResponse(failure("upload_missing"));
    }
    if (meta.size === 0) return problemResponse(failure("file_required"));
    if (meta.size > maxUploadBytes())
      return problemResponse(
        failure("file_too_large", {
          params: { maxMb: Math.round(maxUploadBytes() / 1024 / 1024) },
        }),
      );

    const fileName = safeFileName(name);
    const { id } = await insertUploadedFile({
      submissionId,
      originalName: fileName,
      storageKey: toBlobKey(pathname),
      contentType: (meta.contentType || "application/octet-stream").slice(
        0,
        100,
      ),
      sizeBytes: meta.size,
      uploadedById: user.id,
    });
    return NextResponse.json({ fileId: id, name: fileName });
  } catch (error) {
    return problemFromError(error, { route: "files.register" });
  }
}
