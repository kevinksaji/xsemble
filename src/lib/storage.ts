import "server-only";

import { createReadStream } from "node:fs";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

import { del, get } from "@vercel/blob";

import { env } from "@/env";

/**
 * 1.3 — File Upload cells live on Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set (uploaded
 * straight from the browser, since Vercel caps request bodies at 4.5 MB), otherwise on a local
 * disk / volume (`UPLOAD_DIR`). Blob keys are stored as `blob:<pathname>`; disk keys are plain.
 */
export const blobEnabled = () => Boolean(env.BLOB_READ_WRITE_TOKEN);

const BLOB_PREFIX = "blob:";

/** Blob pathname for a worksheet's uploads; the token route and register route both enforce it. */
export const blobFolder = (submissionId: string) => `uploads/${submissionId}/`;

export const toBlobKey = (pathname: string) => BLOB_PREFIX + pathname;
export const fromBlobKey = (storageKey: string) =>
  storageKey.startsWith(BLOB_PREFIX)
    ? storageKey.slice(BLOB_PREFIX.length)
    : null;

function root(): string {
  return path.resolve(env.UPLOAD_DIR);
}

export const maxUploadBytes = () => env.MAX_UPLOAD_MB * 1024 * 1024;

/** Strip path separators and control characters; keep it readable for downloads. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";

  const cleaned = base.replace(/[\u0000-\u001f\u007f"<>|:*?]/g, "_").trim();
  return (cleaned || "file").slice(0, 200);
}

export async function storeUpload(
  file: File,
): Promise<{ storageKey: string; sizeBytes: number }> {
  const ext = path
    .extname(safeFileName(file.name))
    .toLowerCase()
    .replace(/[^.a-z0-9]/g, "")
    .slice(0, 10);
  const now = new Date();
  const storageKey = path.posix.join(
    String(now.getUTCFullYear()),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    `${crypto.randomUUID()}${ext}`,
  );
  const target = resolveKey(storageKey);
  await mkdir(path.dirname(target), { recursive: true });
  const bytes = Buffer.from(await file.arrayBuffer());
  await writeFile(target, bytes, { flag: "wx" });
  return { storageKey, sizeBytes: bytes.length };
}

function resolveKey(storageKey: string): string {
  const full = path.resolve(root(), storageKey);
  if (!full.startsWith(root() + path.sep))
    throw new Error("Invalid storage key");
  return full;
}

export async function openUpload(
  storageKey: string,
): Promise<{ stream: ReadableStream; size: number } | null> {
  const blobPath = fromBlobKey(storageKey);
  if (blobPath) {
    try {
      const res = await get(blobPath, { access: "private" });
      if (!res || res.statusCode !== 200) return null;
      return { stream: res.stream, size: res.blob.size };
    } catch {
      return null;
    }
  }
  const full = resolveKey(storageKey);
  try {
    const s = await stat(full);
    return {
      stream: Readable.toWeb(createReadStream(full)) as ReadableStream,
      size: s.size,
    };
  } catch {
    return null;
  }
}

/**
 * Removes stored files (Blob or disk). Best effort: one that is already gone is fine, and a
 * failure is logged rather than thrown, since the records pointing at them are already deleted.
 */
export async function deleteUploads(storageKeys: string[]): Promise<void> {
  const blobPaths = storageKeys.map(fromBlobKey).filter((p) => p !== null);
  const diskKeys = storageKeys.filter((k) => fromBlobKey(k) === null);
  const results = await Promise.allSettled([
    ...(blobPaths.length ? [del(blobPaths)] : []),
    ...diskKeys.map((k) => rm(resolveKey(k), { force: true })),
  ]);
  for (const r of results)
    if (r.status === "rejected")
      console.error("[xsemble] Couldn't delete a stored file", r.reason);
}

/** RFC 6266 attachment header with a UTF-8 filename. */
export function attachmentHeader(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
