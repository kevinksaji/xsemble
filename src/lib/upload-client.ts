import { upload } from "@vercel/blob/client";

import { errorMessage } from "@/lib/errors/catalog";

export type UploadedFileRef = { fileId: string; name: string };

/** An upload that failed, with a message fit to show the user. */
export class UploadError extends Error {}

let direct: Promise<boolean> | null = null;

/** Blob storage is on when the server hands out direct-upload tokens; otherwise files go to disk. */
function isDirectUpload(): Promise<boolean> {
  direct ??= fetch("/api/files/token")
    .then((r) => r.json() as Promise<{ direct?: boolean }>)
    .then((j) => Boolean(j.direct))
    .catch(() => false);
  return direct;
}

/**
 * The uploaded file, or an `UploadError` with the server's problem `detail` (RFC 9457). A reply
 * that isn't JSON (e.g. a proxy's own error page) gets the catalog's generic upload message.
 */
async function readUpload(res: Response): Promise<UploadedFileRef> {
  const body: unknown = await res.json().catch(() => null);
  if (res.ok && typeof body === "object" && body !== null) {
    const { fileId, name } = body as Partial<UploadedFileRef>;
    if (fileId && name) return { fileId, name };
  }
  const detail =
    typeof body === "object" && body !== null && "detail" in body
      ? body.detail
      : undefined;
  throw new UploadError(
    typeof detail === "string" ? detail : errorMessage("upload_failed"),
  );
}

async function send(
  submissionId: string,
  file: File,
): Promise<UploadedFileRef> {
  if (!(await isDirectUpload())) {
    const body = new FormData();
    body.set("submissionId", submissionId);
    body.set("file", file);
    return readUpload(await fetch("/api/files", { method: "POST", body }));
  }

  const safeName = file.name.replace(/[^\w. -]/g, "_").slice(-100) || "file";
  const blob = await upload(`uploads/${submissionId}/${safeName}`, file, {
    access: "private",
    handleUploadUrl: "/api/files/token",
    clientPayload: submissionId,
  });
  return readUpload(
    await fetch("/api/files/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        submissionId,
        pathname: blob.pathname,
        name: file.name,
      }),
    }),
  );
}

/**
 * Upload a file into a File Upload cell (1.3). With Blob storage the browser sends the bytes
 * straight to Blob (Vercel caps request bodies at 4.5 MB) and the server then records it;
 * with local disk storage the file goes through /api/files. Every failure is an `UploadError`
 * whose message can be shown as is; a network or Blob client error (whose text is technical)
 * gets the catalog's generic upload message.
 */
export async function uploadWorksheetFile(
  submissionId: string,
  file: File,
): Promise<UploadedFileRef> {
  try {
    return await send(submissionId, file);
  } catch (error) {
    if (error instanceof UploadError) throw error;
    throw new UploadError(errorMessage("upload_failed"), { cause: error });
  }
}
