"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { type ActionResult, fail, ok, zodFail } from "@/lib/action-result";
import { actorOf, requireUser } from "@/lib/auth/dal";
import type { SheetData } from "@/lib/domain/excel-import";
import { remarkTurn, type SubmissionStatus } from "@/lib/domain/status";
import { type ValueIssue, worksheetValuesSchema } from "@/lib/domain/worksheet";
import { readSheetUpload } from "@/lib/spreadsheet";
import { decideSubmission } from "@/repositories/approvals";
import { type PersonSummary, searchApprovers } from "@/repositories/people";
import { addRemark, editRemark, markRemarksRead } from "@/repositories/remarks";
import { canView, getSubmission } from "@/repositories/submissions";
import {
  saveWorksheetValues,
  submitWorksheet,
} from "@/repositories/worksheets";

const valuesInput = z.object({
  submissionId: z.uuid(),
  values: worksheetValuesSchema,
  /** 3.4 — the officer's own project and Approving Officer; both may still be empty in a draft. */
  project: z.string().max(300).nullable(),
  approverPersonId: z.uuid().nullable(),
  revision: z.number().int().min(0),
});

const draftOf = (d: z.output<typeof valuesInput>) => ({
  values: d.values,
  project: d.project,
  approverPersonId: d.approverPersonId,
});

/** 3.2 — autosave (draft retained before submission). */
export async function saveWorksheetAction(
  input: unknown,
): Promise<ActionResult<{ revision: number }>> {
  const user = await requireUser();
  const parsed = valuesInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const result = await saveWorksheetValues(
    parsed.data.submissionId,
    user.personId,
    draftOf(parsed.data),
    parsed.data.revision,
  );
  return result.ok
    ? ok({ revision: result.revision })
    : fail(result.reason, result.code ? { _code: result.code } : undefined);
}

/** 3.4 / 3.6 — submit or resubmit the worksheet. */
export async function submitWorksheetAction(
  input: unknown,
): Promise<
  ActionResult<{ status: SubmissionStatus }> & { issues?: ValueIssue[] }
> {
  const user = await requireUser();
  const parsed = valuesInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const result = await submitWorksheet(
    actorOf(user),
    parsed.data.submissionId,
    user.personId,
    draftOf(parsed.data),
    parsed.data.revision,
  );
  if (!result.ok)
    return {
      ...fail(result.reason),
      issues: "issues" in result ? result.issues : undefined,
    };
  revalidatePath("/worksheets");
  return ok({ status: result.status });
}

/** 4.3 / 4.4 — AO decision. Returning requires a remark. */
export async function decideSubmissionAction(
  input: unknown,
): Promise<ActionResult<{ status: SubmissionStatus }>> {
  const user = await requireUser();
  const parsed = z
    .object({
      submissionId: z.uuid(),
      decision: z.enum(["return", "approve"]),
      remark: z.string().trim().max(5_000).nullable(),
    })
    .safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const result = await decideSubmission(
    actorOf(user),
    parsed.data.submissionId,
    user.personId,
    parsed.data.decision,
    parsed.data.remark,
  );
  if (!result.ok) return fail(result.reason);
  revalidatePath("/reviews");
  return ok({ status: result.status });
}

// ─── Remarks ──────────────────────────────────────────────────────────────────

const remarkBody = z.string().trim().min(1, "Write a remark first").max(5_000);

/** 3.3 / 4.3 — a party may add remarks during their own turn, before the deadline. */
export async function addRemarkAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = z
    .object({ submissionId: z.uuid(), body: remarkBody })
    .safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const sub = await getSubmission(parsed.data.submissionId);
  if (!sub) return fail("Worksheet not found");
  const role = canView(sub, user);
  if (role !== "officer" && role !== "approver")
    return fail("Only the officer and their Approving Officer can add remarks");
  if (sub.deadlineAt.getTime() <= Date.now())
    return fail("The deadline has passed — remarks are closed");
  const turn = remarkTurn(sub.status);
  if (turn !== role)
    return fail(
      role === "officer"
        ? "Remarks can be added while the worksheet is in Draft or Returned"
        : "Remarks can be added while the worksheet is awaiting your review",
    );
  await addRemark(sub.id, user.id, parsed.data.body);
  return ok();
}

/** 3.3 — authors can edit or delete their own remark until the turn ends. */
export async function updateRemarkAction(
  input: unknown,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = z
    .object({ remarkId: z.uuid(), body: remarkBody.nullable() })
    .safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const updated = await editRemark(
    parsed.data.remarkId,
    user.id,
    parsed.data.body,
  );
  return updated ? ok() : fail("This remark can no longer be changed");
}

export async function markRemarksReadAction(
  input: unknown,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = z.object({ submissionId: z.uuid() }).safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const sub = await getSubmission(parsed.data.submissionId);
  if (!sub || !canView(sub, user)) return fail("Worksheet not found");
  await markRemarksRead(sub.id, user.id);
  return ok();
}

/** 6.1 — read an uploaded .xlsx/.csv for an Officer; matching to fields happens in the worksheet. */
export async function parseWorksheetFileAction(
  formData: FormData,
): Promise<ActionResult<SheetData & { fileName: string }>> {
  await requireUser();
  return readSheetUpload(formData);
}

/** 3.4 — the Approving Officers an officer can pick from, for the picker on their worksheet. */
export async function searchApproversAction(
  q: string,
): Promise<PersonSummary[]> {
  const user = await requireUser();
  return searchApprovers(z.string().max(100).catch("").parse(q), user.personId);
}
