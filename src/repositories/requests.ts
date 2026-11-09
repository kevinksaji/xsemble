import "server-only";

import { and, asc, desc, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  collationRequests,
  groups,
  people,
  submissions,
  uploadedFiles,
} from "@/db/schema";
import { getDb } from "@/lib/db";
import { APPROVED, type SubmissionStatus } from "@/lib/domain/status";
import type { WorksheetValues } from "@/lib/domain/worksheet";
import { type ActionFailure, failure } from "@/lib/errors/result";

import { type Actor, recordAudit } from "./audit";

/** Reads of collation requests and their worksheets (2.4, 2.5, 2.8). */

export type RequestListItem = {
  id: string;
  ref: string;
  name: string;
  templateId: string | null;
  templateName: string;
  deadlineDate: string;
  deadlineAt: Date;
  createdAt: Date;
  statuses: SubmissionStatus[];
};

/** 2.4 — every request with its submission statuses (aggregated in SQL). */
export async function listRequests(): Promise<RequestListItem[]> {
  return getDb()
    .select({
      id: collationRequests.id,
      ref: collationRequests.ref,
      name: collationRequests.name,
      templateId: collationRequests.templateId,
      templateName: collationRequests.templateName,
      deadlineDate: collationRequests.deadlineDate,
      deadlineAt: collationRequests.deadlineAt,
      createdAt: collationRequests.createdAt,
      statuses: sql<
        SubmissionStatus[]
      >`coalesce(array_agg(${submissions.status}::text) filter (where ${submissions.id} is not null), '{}')`,
    })
    .from(collationRequests)
    .leftJoin(submissions, eq(submissions.requestId, collationRequests.id))
    .groupBy(collationRequests.id)
    .orderBy(desc(collationRequests.createdAt));
}

/** A request with the name of its group (null once that group is deleted). */
export async function getRequestByRef(ref: string) {
  const [row] = await getDb()
    .select({ ...getTableColumns(collationRequests), groupName: groups.name })
    .from(collationRequests)
    .leftJoin(groups, eq(groups.id, collationRequests.groupId))
    .where(eq(collationRequests.ref, ref));
  return row ?? null;
}

const approver = alias(people, "approver");

export type TrackingRow = {
  id: string;
  officerPersonId: string;
  officerName: string;
  department: string | null;
  /** Set by the officer on their worksheet (3.4); null until then. */
  project: string | null;
  approverName: string | null;
  status: SubmissionStatus;
  lastSubmittedAt: Date | null;
  decidedAt: Date | null;
};

/** 2.5 — submission tracking within a request. */
export async function listTracking(requestId: string): Promise<TrackingRow[]> {
  return getDb()
    .select({
      id: submissions.id,
      officerPersonId: submissions.officerPersonId,
      officerName: people.name,
      department: submissions.department,
      project: submissions.project,
      approverName: approver.name,
      status: submissions.status,
      lastSubmittedAt: submissions.lastSubmittedAt,
      decidedAt: submissions.decidedAt,
    })
    .from(submissions)
    .innerJoin(people, eq(people.id, submissions.officerPersonId))
    .leftJoin(approver, eq(approver.id, submissions.approverPersonId))
    .where(eq(submissions.requestId, requestId))
    .orderBy(asc(people.name));
}

export type MasterRow = {
  submissionId: string;
  project: string | null;
  officerName: string;
  status: SubmissionStatus;
  values: WorksheetValues;
};

/** 2.8 — one line per Approved or Auto-approved worksheet: PMC, Project, then the fields. */
export async function listMasterRows(requestId: string): Promise<MasterRow[]> {
  const subs = await getDb()
    .select({
      id: submissions.id,
      project: submissions.project,
      officerName: people.name,
      status: submissions.status,
      values: submissions.values,
    })
    .from(submissions)
    .innerJoin(people, eq(people.id, submissions.officerPersonId))
    .where(
      and(
        eq(submissions.requestId, requestId),
        inArray(submissions.status, [...APPROVED]),
      ),
    )
    .orderBy(asc(people.name));
  return subs.map((s) => ({
    submissionId: s.id,
    project: s.project,
    officerName: s.officerName,
    status: s.status,
    values: s.values,
  }));
}

/**
 * 2.12 — deletes a request with everything launched for it: its worksheets, and through them
 * their remarks, read markers and File Upload records (all cascade). The stored files themselves
 * live outside the database, so their keys come back for the caller to remove once this commits.
 */
export async function deleteRequest(
  actor: Actor,
  ref: string,
): Promise<{ ok: true; name: string; storageKeys: string[] } | ActionFailure> {
  return getDb().transaction(async (tx) => {
    const [request] = await tx
      .select({ id: collationRequests.id, name: collationRequests.name })
      .from(collationRequests)
      .where(eq(collationRequests.ref, ref))
      .for("update");
    if (!request) return failure("not_found");
    const files = await tx
      .select({ storageKey: uploadedFiles.storageKey })
      .from(uploadedFiles)
      .innerJoin(submissions, eq(submissions.id, uploadedFiles.submissionId))
      .where(eq(submissions.requestId, request.id));
    const removed = await tx
      .delete(submissions)
      .where(eq(submissions.requestId, request.id))
      .returning({ status: submissions.status });
    await tx
      .delete(collationRequests)
      .where(eq(collationRequests.id, request.id));
    const approved = removed.filter((r) => APPROVED.includes(r.status)).length;
    await recordAudit(tx, {
      actor,
      action: "request.delete",
      entityType: "request",
      entityId: request.id,
      summary: `Deleted "${request.name}" (${ref}) with ${removed.length} worksheet(s), ${approved} approved`,
      details: { ref, worksheets: removed.length, approved },
    });
    return {
      ok: true as const,
      name: request.name,
      storageKeys: files.map((f) => f.storageKey),
    };
  });
}
