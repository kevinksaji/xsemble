import "server-only";

import { and, eq, gt, inArray } from "drizzle-orm";

import { collationRequests, submissions, uploadedFiles } from "@/db/schema";
import { getDb } from "@/lib/db";
import { OFFICER_EDITABLE } from "@/lib/domain/status";

/** File Upload records (1.3). */

export async function insertUploadedFile(input: {
  submissionId: string;
  originalName: string;
  storageKey: string;
  contentType: string;
  sizeBytes: number;
  uploadedById: string;
}): Promise<{ id: string }> {
  const [row] = await getDb()
    .insert(uploadedFiles)
    .values(input)
    .returning({ id: uploadedFiles.id });
  return row;
}

export async function getUploadedFile(id: string) {
  const [row] = await getDb()
    .select({
      id: uploadedFiles.id,
      originalName: uploadedFiles.originalName,
      storageKey: uploadedFiles.storageKey,
      contentType: uploadedFiles.contentType,
      sizeBytes: uploadedFiles.sizeBytes,
      submissionId: uploadedFiles.submissionId,
      officerPersonId: submissions.officerPersonId,
      approverPersonId: submissions.approverPersonId,
    })
    .from(uploadedFiles)
    .innerJoin(submissions, eq(submissions.id, uploadedFiles.submissionId))
    .where(eq(uploadedFiles.id, id));
  return row ?? null;
}

/** Officer may upload into their own editable, pre-deadline worksheet. */
export async function canUploadTo(
  submissionId: string,
  personId: string,
): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: submissions.id })
    .from(submissions)
    .innerJoin(
      collationRequests,
      eq(collationRequests.id, submissions.requestId),
    )
    .where(
      and(
        eq(submissions.id, submissionId),
        eq(submissions.officerPersonId, personId),
        inArray(submissions.status, [...OFFICER_EDITABLE]),
        gt(collationRequests.deadlineAt, new Date()),
      ),
    );
  return Boolean(row);
}
