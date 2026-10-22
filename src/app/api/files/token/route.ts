import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/dal";
import { blobEnabled, blobFolder, maxUploadBytes } from "@/lib/storage";
import { canUploadTo } from "@/repositories/files";

/** Tells the browser which upload path to use: direct-to-Blob, or the disk upload at /api/files. */
export function GET() {
  return NextResponse.json({ direct: blobEnabled() });
}

/**
 * Issues a short-lived Vercel Blob client token so the browser can upload straight to storage
 * (Vercel functions reject request bodies over 4.5 MB). The token is scoped to the caller's own
 * editable worksheet folder and the upload size limit.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Sign in again" }, { status: 401 });
  if (!blobEnabled())
    return NextResponse.json({ error: "Not available" }, { status: 400 });

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "Invalid upload" }, { status: 400 });
  }

  try {
    const result = await handleUpload({
      request,
      body,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const submissionId = z.uuid().safeParse(clientPayload);
        if (
          !submissionId.success ||
          !pathname.startsWith(blobFolder(submissionId.data)) ||
          !(await canUploadTo(submissionId.data, user.personId))
        )
          throw new Error("This worksheet can't be changed");
        return {
          maximumSizeInBytes: maxUploadBytes(),
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Upload failed" },
      { status: 400 },
    );
  }
}
