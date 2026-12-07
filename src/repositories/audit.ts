import "server-only";

import { and, count, desc, ilike, inArray, or, type SQL } from "drizzle-orm";

import { auditEvents } from "@/db/schema";
import { type Db, getDb, type Tx } from "@/lib/db";
import type { AuditEntityType } from "@/lib/domain/audit";

/** 7.4 — audited actions. */
type AuditAction =
  | "template.create"
  | "template.update"
  | "template.delete"
  | "group.create"
  | "group.update"
  | "group.delete"
  | "request.launch"
  | "request.add_officers"
  | "request.delete"
  | "submission.submit"
  | "submission.resubmit"
  | "submission.return"
  | "submission.approve"
  | "submission.auto_approve"
  | "submission.not_submitted"
  | "submission.edit"
  | "account.bootstrap"
  | "account.create"
  | "account.activate"
  | "account.disable"
  | "account.enable"
  | "account.reset_link"
  | "account.grant_pmo"
  | "account.revoke_pmo"
  | "account.password_set"
  | "account.login"
  | "account.login_failed"
  | "account.locked"
  | "account.logout";

export type Actor = { id: string; label: string } | null;

export type AuditInput = {
  actor: Actor;
  action: AuditAction;
  entityType: AuditEntityType;
  /** The id of the row it happened to (a UUID). */
  entityId: string;
  summary: string;
  details?: Record<string, unknown>;
};

export async function recordAudit(
  exec: Db | Tx,
  input: AuditInput,
): Promise<void> {
  await exec.insert(auditEvents).values({
    actorUserId: input.actor?.id ?? null,
    actorLabel: input.actor?.label ?? "System",
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    summary: input.summary,
    details: input.details ?? null,
  });
}

export async function listAuditEvents(opts: {
  q?: string;
  entityTypes: AuditEntityType[];
  limit: number;
  offset: number;
}) {
  const db = getDb();
  const filters: SQL[] = [];
  filters.push(inArray(auditEvents.entityType, opts.entityTypes));
  if (opts.q) {
    const term = `%${opts.q}%`;
    const match = or(
      ilike(auditEvents.summary, term),
      ilike(auditEvents.actorLabel, term),
    );
    if (match) filters.push(match);
  }
  const where = filters.length ? and(...filters) : undefined;
  const [rows, [{ total }]] = await Promise.all([
    db
      .select()
      .from(auditEvents)
      .where(where)
      .orderBy(desc(auditEvents.createdAt))
      .limit(opts.limit)
      .offset(opts.offset),
    db.select({ total: count() }).from(auditEvents).where(where),
  ]);
  return { rows, total };
}

/** Standalone audit write (outside a larger transaction). */
export async function audit(input: AuditInput): Promise<void> {
  await recordAudit(getDb(), input);
}
