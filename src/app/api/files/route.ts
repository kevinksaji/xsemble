import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/dal";
import {
  blobEnabled,
  maxUploadBytes,
  safeFileName,
  storeUpload,
} from "@/lib/storage";
import { canUploadTo, insertUploadedFile } from "@/repositories/files";

/** Upload a file into a File Upload cell of the caller's own editable worksheet. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Sign in again" }, { status: 401 });

  // With Blob storage the browser uploads directly (/api/files/token + /api/files/register).
  if (blobEnabled())
    return NextResponse.json({ error: "Use direct upload" }, { status: 400 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload" }, { status: 400 });
  }
  const submissionId = z.uuid().safeParse(form.get("submissionId"));
  const file = form.get("file");
  if (!submissionId.success || !(file instanceof File) || file.size === 0)
    return NextResponse.json({ error: "Choose a file" }, { status: 400 });
  if (file.size > maxUploadBytes())
    return NextResponse.json(
      {
        error: `Files can be up to ${Math.round(maxUploadBytes() / 1024 / 1024)} MB`,
      },
      { status: 413 },
    );
  if (!(await canUploadTo(submissionId.data, user.personId)))
    return NextResponse.json(
      { error: "This worksheet can't be changed" },
      { status: 403 },
    );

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
}
