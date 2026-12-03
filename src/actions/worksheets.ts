"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { actorOf, requireUser } from "@/lib/auth/dal";
import { defineAction } from "@/lib/define-action";
import { ok } from "@/lib/errors/result";
import {
  approveManySchema,
  decideSchema,
  saveDetailsSchema,
  saveValuesSchema,
  submitWorksheetSchema,
} from "@/lib/schemas/worksheets";
import { readSheetUpload } from "@/lib/spreadsheet";
import { approveSubmissions, decideSubmission } from "@/repositories/approvals";
import { type PersonSummary, searchApprovers } from "@/repositories/people";
import {
  saveSubmissionDetails,
  saveWorksheetValues,
  submitWorksheet,
} from "@/repositories/worksheets";

/** Worksheet writes: values, the officer's details, submit, and approvers' decisions. */

/** 3.2 / 4.2 — autosave of the values by whoever holds the worksheet. */
export const saveValuesAction = defineAction(
  {
    name: "worksheets.save_values",
    auth: requireUser,
    input: saveValuesSchema,
  },
  async ({ submissionId, values, revision }, { user }) => {
    const saved = await saveWorksheetValues(
      actorOf(user),
      submissionId,
      user,
      values,
      revision,
    );
    return saved.ok ? ok({ revision: saved.revision }) : saved;
  },
);

/** 3.4 — the officer's project and approvers, saved with the draft. */
export const saveDetailsAction = defineAction(
  {
    name: "worksheets.save_details",
    auth: requireUser,
    input: saveDetailsSchema,
  },
  async ({ submissionId, project, chain, revision }, { user }) => {
    const saved = await saveSubmissionDetails(
      submissionId,
      user,
      { project, chain },
      revision,
    );
    return saved.ok ? ok({ revision: saved.revision }) : saved;
  },
);

/**
 * 3.4 / 3.6 — submit or resubmit the worksheet as saved. Missing details come back under
 * `project` and `chain.<level>`, cells that block it under `values.<field id>`.
 */
export const submitWorksheetAction = defineAction(
  {
    name: "worksheets.submit",
    auth: requireUser,
    input: submitWorksheetSchema,
  },
  async ({ submissionId, revision }, { user }) => {
    const submitted = await submitWorksheet(
      actorOf(user),
      submissionId,
      user,
      revision,
    );
    if (!submitted.ok) return submitted;
    revalidatePath("/worksheets");
    return ok({ level: submitted.level, resubmitted: submitted.resubmitted });
  },
);

/** 4.3 / 4.4 — the deciding approver approves, or returns it with a reason. */
export const decideSubmissionAction = defineAction(
  { name: "worksheets.decide", auth: requireUser, input: decideSchema },
  async ({ submissionId, decision, remark }, { user }) => {
    const decided = await decideSubmission(
      actorOf(user),
      submissionId,
      user,
      decision,
      remark,
    );
    if (!decided.ok) return decided;
    revalidatePath("/reviews");
    return ok({ status: decided.status, nextLevel: decided.nextLevel });
  },
);

/**
 * 4.4 — approve several worksheets from the review list. Each id is checked again on the server
 * as if approved one by one; any that cannot be approved now are skipped with their reason.
 */
export const approveSubmissionsAction = defineAction(
  {
    name: "worksheets.approve_many",
    auth: requireUser,
    input: approveManySchema,
  },
  async ({ submissionIds }, { user }) => {
    const result = await approveSubmissions(actorOf(user), user, submissionIds);
    if (result.approved.length > 0) revalidatePath("/reviews");
    return ok(result);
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

/** 3.4 — the people an officer can pick as approvers. A read for the picker, so it returns data. */
export async function searchApproversAction(
  q: string,
): Promise<PersonSummary[]> {
  const user = await requireUser();
  return searchApprovers(z.string().max(100).catch("").parse(q), user.personId);
}
