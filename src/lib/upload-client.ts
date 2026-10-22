import { upload } from "@vercel/blob/client";

export type UploadedFileRef = { fileId: string; name: string };

let direct: Promise<boolean> | null = null;

/** Blob storage is on when the server hands out direct-upload tokens; otherwise files go to disk. */
function isDirectUpload(): Promise<boolean> {
  direct ??= fetch("/api/files/token")
    .then((r) => r.json() as Promise<{ direct?: boolean }>)
    .then((j) => Boolean(j.direct))
    .catch(() => false);
  return direct;
}

async function readJson(res: Response): Promise<UploadedFileRef> {
  const json = (await res.json()) as Partial<UploadedFileRef> & {
    error?: string;
  };
  if (!res.ok || !json.fileId || !json.name)
    throw new Error(json.error ?? "Upload failed");
  return { fileId: json.fileId, name: json.name };
}

/**
 * Upload a file into a File Upload cell (1.3). With Blob storage the browser sends the bytes
 * straight to Blob (Vercel caps request bodies at 4.5 MB) and the server then records it;
 * with local disk storage the file goes through /api/files.
 */
export async function uploadWorksheetFile(
  submissionId: string,
  file: File,
): Promise<UploadedFileRef> {
  if (!(await isDirectUpload())) {
    const body = new FormData();
    body.set("submissionId", submissionId);
    body.set("file", file);
    return readJson(await fetch("/api/files", { method: "POST", body }));
  }

  const safeName = file.name.replace(/[^\w. -]/g, "_").slice(-100) || "file";
  const blob = await upload(`uploads/${submissionId}/${safeName}`, file, {
    access: "private",
    handleUploadUrl: "/api/files/token",
    clientPayload: submissionId,
  });
  return readJson(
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
