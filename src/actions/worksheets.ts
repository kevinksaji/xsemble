"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { actorOf, requireUser } from "@/lib/auth/dal";
import { defineAction } from "@/lib/define-action";
import { remarkTurn } from "@/lib/domain/status";
import { worksheetValuesSchema } from "@/lib/domain/worksheet";
import { failure, ok } from "@/lib/errors/result";
import { readSheetUpload } from "@/lib/spreadsheet";
import { decideSubmission } from "@/repositories/approvals";
import { type PersonSummary, searchApprovers } from "@/repositories/people";
import { addRemark, editRemark, markRemarksRead } from "@/repositories/remarks";
import { getSubmission, remarkParticipant } from "@/repositories/submissions";
import {
  saveWorksheetValues,
  submitWorksheet,
} from "@/repositories/worksheets";

const worksheetInput = z.object({
  submissionId: z.uuid(),
  values: worksheetValuesSchema,
  /** 3.4 — the officer's own project and Approving Officer; both may still be empty in a draft. */
  project: z.string().max(300).nullable(),
  approverPersonId: z.uuid().nullable(),
  revision: z.number().int().min(0),
});

const draftOf = (d: z.output<typeof worksheetInput>) => ({
  values: d.values,
  project: d.project,
  approverPersonId: d.approverPersonId,
});

/** 3.2 — autosave (draft retained before submission). */
export const saveWorksheetAction = defineAction(
  { name: "worksheets.save", auth: requireUser, input: worksheetInput },
  async (input, { user }) => {
    const saved = await saveWorksheetValues(
      input.submissionId,
      user.personId,
      draftOf(input),
      input.revision,
    );
    return saved.ok ? ok({ revision: saved.revision }) : saved;
  },
);

/**
 * 3.4 / 3.6 — submit or resubmit the worksheet. A cell that blocks submission comes back in the
 * field errors under `values.<field id>` (see `valueIssuesFrom`).
 */
export const submitWorksheetAction = defineAction(
  { name: "worksheets.submit", auth: requireUser, input: worksheetInput },
  async (input, { user }) => {
    const submitted = await submitWorksheet(
      actorOf(user),
      input.submissionId,
      user.personId,
      draftOf(input),
      input.revision,
    );
    if (!submitted.ok) return submitted;
    revalidatePath("/worksheets");
    return ok({ status: submitted.status });
  },
);

/** 4.3 / 4.4 — AO decision. Returning requires a remark. */
export const decideSubmissionAction = defineAction(
  {
    name: "worksheets.decide",
    auth: requireUser,
    input: z.object({
      submissionId: z.uuid(),
      decision: z.enum(["return", "approve"]),
      remark: z.string().trim().max(5_000).nullable(),
    }),
  },
  async ({ submissionId, decision, remark }, { user }) => {
    const decided = await decideSubmission(
      actorOf(user),
      submissionId,
      user.personId,
      decision,
      remark,
    );
    if (!decided.ok) return decided;
    revalidatePath("/reviews");
    return ok({ status: decided.status });
  },
);

// ─── Remarks ──────────────────────────────────────────────────────────────────

const remarkBody = z.string().trim().min(1, "Write a remark first.").max(5_000);

/** 3.3 / 4.3 — a party may add remarks during their own turn, before the deadline. */
export const addRemarkAction = defineAction(
  {
    name: "remarks.add",
    auth: requireUser,
    input: z.object({ submissionId: z.uuid(), body: remarkBody }),
  },
  async ({ submissionId, body }, { user }) => {
    const sub = await getSubmission(submissionId);
    if (!sub) return failure("not_found");
    const role = remarkParticipant(sub, user);
    if (!role) return failure("remarks_not_participant");
    if (sub.deadlineAt.getTime() <= Date.now())
      return failure("remarks_closed");
    if (remarkTurn(sub.status) !== role)
      return failure(
        role === "officer" ? "remarks_officer_turn" : "remarks_approver_turn",
      );
    await addRemark(sub.id, user.id, body);
    return ok();
  },
);

/** 3.3 — authors can edit or delete (`body: null`) their own remark until the turn ends. */
export const updateRemarkAction = defineAction(
  {
    name: "remarks.update",
    auth: requireUser,
    input: z.object({ remarkId: z.uuid(), body: remarkBody.nullable() }),
  },
  async ({ remarkId, body }, { user }) => {
    const updated = await editRemark(remarkId, user.id, body);
    return updated ? ok() : failure("remark_locked");
  },
);

/** 3.5 — clears the "new remark" indicator for the viewer: the officer or their AO (3.3). */
export const markRemarksReadAction = defineAction(
  {
    name: "remarks.mark_read",
    auth: requireUser,
    input: z.object({ submissionId: z.uuid() }),
  },
  async ({ submissionId }, { user }) => {
    const sub = await getSubmission(submissionId);
    if (!sub || !remarkParticipant(sub, user)) return failure("not_found");
    await markRemarksRead(sub.id, user.id);
    return ok();
  },
);

/** 6.1 — read an uploaded .xlsx/.csv for an Officer; matching to fields happens in the worksheet. */
export const parseWorksheetFileAction = defineAction(
  {
    name: "worksheets.parse_file",
    auth: requireUser,
    input: z.instanceof(FormData),
  },
  (formData) => readSheetUpload(formData),
);

/** 3.4 — the Approving Officers an officer can pick from. A read for the picker, so it returns data. */
export async function searchApproversAction(
  q: string,
): Promise<PersonSummary[]> {
  const user = await requireUser();
  return searchApprovers(z.string().max(100).catch("").parse(q), user.personId);
}
