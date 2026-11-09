import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/dal";
import { problemResponse } from "@/lib/errors/problem";
import { failure } from "@/lib/errors/result";
import { problemFromError } from "@/lib/errors/server";
import {
  blobEnabled,
  maxUploadBytes,
  safeFileName,
  storeUpload,
} from "@/lib/storage";
import { canUploadTo, insertUploadedFile } from "@/repositories/files";

/** Upload a file into a File Upload cell of the caller's own editable worksheet. */
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return problemResponse(failure("unauthenticated"));

    // With Blob storage the browser uploads directly (/api/files/token + /api/files/register),
    // so a request here is a broken client.
    if (blobEnabled()) return problemResponse(failure("invalid_input"));

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return problemResponse(failure("invalid_input"));
    }
    const submissionId = z.uuid().safeParse(form.get("submissionId"));
    const file = form.get("file");
    if (!submissionId.success) return problemResponse(failure("invalid_input"));
    if (!(file instanceof File) || file.size === 0)
      return problemResponse(failure("file_required"));
    if (file.size > maxUploadBytes())
      return problemResponse(
        failure("file_too_large", {
          params: { maxMb: Math.round(maxUploadBytes() / 1024 / 1024) },
        }),
      );
    if (!(await canUploadTo(submissionId.data, user.personId)))
      return problemResponse(failure("worksheet_not_editable"));

    const name = safeFileName(file.name);
    const { storageKey, sizeBytes } = await storeUpload(file);
    const { id } = await insertUploadedFile({
      submissionId: submissionId.data,
      originalName: name,
      storageKey,
      contentType: (file.type || "application/octet-stream").slice(0, 100),
      sizeBytes,
      uploadedById: user.id,
    });
    return NextResponse.json({ fileId: id, name });
  } catch (error) {
    return problemFromError(error, { route: "files.upload" });
  }
}
