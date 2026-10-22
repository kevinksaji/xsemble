import "server-only";

import { forbidden } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/dal";
import { PAGE_SIZE } from "@/lib/pagination";
import { listAuditEvents } from "@/repositories/audit";

const AUDIT_PAGE_SIZE = PAGE_SIZE;

export async function listAuditQuery(opts: {
  q?: string;
  type?: string;
  page?: number;
}) {
  const user = await requireUser();
  if (!user.isPmo && !user.isSuperAdmin) forbidden();
  const q = z.string().max(100).optional().catch(undefined).parse(opts.q);
  // Account events are the super admin's concern; PMO sees the collation workflow.
  const allowed = user.isSuperAdmin
    ? ["template", "group", "request", "submission", "account"]
    : ["template", "group", "request", "submission"];
  const type = z
    .enum(allowed as [string, ...string[]])
    .optional()
    .catch(undefined)
    .parse(opts.type);
  const page = z
    .number()
    .int()
    .min(1)
    .catch(1)
    .parse(opts.page ?? 1);
  const result = await listAuditEvents({
    q,
    entityTypes: type ? [type] : allowed,
    limit: AUDIT_PAGE_SIZE,
    offset: (page - 1) * AUDIT_PAGE_SIZE,
  });
  return { ...result, page, pageSize: AUDIT_PAGE_SIZE, types: allowed };
}
