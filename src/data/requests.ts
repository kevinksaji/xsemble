import "server-only";

import { z } from "zod";

import { requirePmo } from "@/lib/auth/dal";
import { daysFromToday, isPastDeadline } from "@/lib/domain/deadline";
import { requestProgress, requestStatus } from "@/lib/domain/status";
import { listGroupsWithMembers } from "@/repositories/groups";
import { getCopyPreview, listCopySources } from "@/repositories/launch";
import {
  getRequestByRef,
  listMasterRows,
  listRequests,
  listTracking,
} from "@/repositories/requests";
import { getTemplate, listTemplates } from "@/repositories/templates";

/** 2.4 — cover page. */
export async function listRequestsQuery() {
  await requirePmo();
  const now = new Date();
  return (await listRequests()).map((r) => {
    const passed = isPastDeadline(r.deadlineAt, now);
    return {
      ...r,
      status: requestStatus(r.statuses, passed),
      progress: requestProgress(r.statuses),
      deadlinePassed: passed,
      daysLeft: daysFromToday(r.deadlineDate, now),
    };
  });
}

/** 2.5 / 2.8 — request detail with tracking and the Master Worksheet. */
export async function getRequestDetailQuery(ref: string) {
  await requirePmo();
  const parsed = z
    .string()
    .regex(/^req_[a-z0-9]+$/)
    .safeParse(ref);
  if (!parsed.success) return null;
  const request = await getRequestByRef(parsed.data);
  if (!request) return null;
  const [tracking, masterRows] = await Promise.all([
    listTracking(request.id),
    listMasterRows(request.id),
  ]);
  const statuses = tracking.map((t) => t.status);
  const passed = isPastDeadline(request.deadlineAt);
  return {
    request,
    tracking,
    masterRows,
    status: requestStatus(statuses, passed),
    progress: requestProgress(statuses),
    deadlinePassed: passed,
  };
}

/** 2.1 / 2.2 / 2.10 — what the launch page needs. */
export async function getLaunchContextQuery(opts: {
  templateId?: string;
  /** 2.10 — ref of the request to pre-fill from. */
  copyFrom?: string;
}) {
  await requirePmo();
  const templateId = z
    .uuid()
    .optional()
    .catch(undefined)
    .parse(opts.templateId);
  const copyFrom = z
    .string()
    .regex(/^req_[a-z0-9]+$/)
    .optional()
    .catch(undefined)
    .parse(opts.copyFrom);
  const [templates, groups, template] = await Promise.all([
    listTemplates(),
    listGroupsWithMembers(),
    templateId ? getTemplate(templateId) : null,
  ]);
  // 2.10 — earlier requests on this template (or the one being copied) are the pre-fill options.
  const copySources = template ? await listCopySources(template.id) : [];
  const copyPreview =
    copyFrom && template ? await getCopyPreview(copyFrom, template.id) : null;
  return {
    templates,
    groups,
    template,
    copySources,
    copyPreview,
  };
}

export type { MasterRow, TrackingRow } from "@/repositories/requests";

export type CopySource = Awaited<
  ReturnType<typeof getLaunchContextQuery>
>["copySources"][number];
export type CopyPreview = Awaited<
  ReturnType<typeof getLaunchContextQuery>
>["copyPreview"];
