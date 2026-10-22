import "server-only";

import { createReadStream } from "node:fs";
import { mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

import { env } from "@/env";

/** 1.3 — File Upload cells live on a local disk / volume (`UPLOAD_DIR`). */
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

/** RFC 6266 attachment header with a UTF-8 filename. */
export function attachmentHeader(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
