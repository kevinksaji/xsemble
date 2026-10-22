import { head } from "@vercel/blob";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/dal";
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
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Sign in again" }, { status: 401 });
  if (!blobEnabled())
    return NextResponse.json({ error: "Not available" }, { status: 400 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Invalid upload" }, { status: 400 });
  const { submissionId, pathname, name } = parsed.data;

  // Only blobs the token route allowed for this worksheet can be attached to it.
  if (!pathname.startsWith(blobFolder(submissionId)))
    return NextResponse.json({ error: "Invalid upload" }, { status: 400 });
  if (!(await canUploadTo(submissionId, user.personId)))
    return NextResponse.json(
      { error: "This worksheet can't be changed" },
      { status: 403 },
    );

  let meta: Awaited<ReturnType<typeof head>>;
  try {
    meta = await head(pathname);
  } catch {
    return NextResponse.json({ error: "Upload not found" }, { status: 400 });
  }
  if (meta.size === 0 || meta.size > maxUploadBytes())
    return NextResponse.json({ error: "Invalid file size" }, { status: 413 });

  const fileName = safeFileName(name);
  const { id } = await insertUploadedFile({
    submissionId,
    originalName: fileName,
    storageKey: toBlobKey(pathname),
    contentType: (meta.contentType || "application/octet-stream").slice(0, 100),
    sizeBytes: meta.size,
    uploadedById: user.id,
  });
  return NextResponse.json({ fileId: id, name: fileName });
}
