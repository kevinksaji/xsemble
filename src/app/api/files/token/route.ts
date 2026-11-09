import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/dal";
import { AppError } from "@/lib/errors/app-error";
import { problemResponse } from "@/lib/errors/problem";
import { failure } from "@/lib/errors/result";
import { problemFromError } from "@/lib/errors/server";
import { blobEnabled, blobFolder, maxUploadBytes } from "@/lib/storage";
import { canUploadTo } from "@/repositories/files";

/** Tells the browser which upload path to use: direct-to-Blob, or the disk upload at /api/files. */
export function GET() {
  return NextResponse.json({ direct: blobEnabled() });
}

/**
 * Issues a short-lived Vercel Blob client token so the browser can upload straight to storage
 * (Vercel functions reject request bodies over 4.5 MB). The token is scoped to the caller's own
 * editable worksheet folder and the upload size limit. The Blob client ignores this route's error
 * body, so `upload-client.ts` shows its own message when a token is refused.
 */
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return problemResponse(failure("unauthenticated"));
    if (!blobEnabled()) return problemResponse(failure("invalid_input"));

    let body: HandleUploadBody;
    try {
      body = (await request.json()) as HandleUploadBody;
    } catch {
      return problemResponse(failure("invalid_input"));
    }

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
          throw new AppError("worksheet_not_editable");
        return {
          maximumSizeInBytes: maxUploadBytes(),
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    return problemFromError(error, { route: "files.token" });
  }
}
