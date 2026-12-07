"use server";

import { z } from "zod";

import { requireUser } from "@/lib/auth/dal";
import { defineAction } from "@/lib/define-action";
import { threadMember, worksheetAccess } from "@/lib/domain/access";
import { failure, ok } from "@/lib/errors/result";
import { addRemarkSchema, updateRemarkSchema } from "@/lib/schemas/worksheets";
import { addRemark, editRemark, markRemarksRead } from "@/repositories/remarks";
import { getSubmission, partiesOf } from "@/repositories/submissions";

/** The remarks thread: the officer's and their approvers', never the PMO's (3.3, 3.5, 4.3). */

/** 3.3 / 4.3 — whoever holds the worksheet may add a remark, before the deadline. */
export const addRemarkAction = defineAction(
  { name: "remarks.add", auth: requireUser, input: addRemarkSchema },
  async ({ submissionId, body }, { user }) => {
    const sub = await getSubmission(submissionId);
    if (!sub) return failure("not_found");
    const parties = partiesOf(sub);
    const member = threadMember(parties, user);
    if (!member) return failure("remarks_not_participant");
    if (parties.deadlinePassed) return failure("remarks_closed");
    if (!worksheetAccess(parties, member).canRemark)
      return failure(
        member.kind === "officer"
          ? "remarks_officer_turn"
          : "remarks_approver_turn",
      );
    const added = await addRemark(sub.id, user.id, body, sub.turn);
    if (!added.ok) return added;
    return ok();
  },
);

/** 3.3 — authors can edit or delete (`body: null`) their own remark until their turn ends. */
export const updateRemarkAction = defineAction(
  { name: "remarks.update", auth: requireUser, input: updateRemarkSchema },
  async ({ remarkId, body }, { user }) => {
    const updated = await editRemark(remarkId, user.id, body);
    return updated ? ok() : failure("remark_locked");
  },
);

/** 3.5 — clears the "new remark" indicator for a member of the thread. */
export const markRemarksReadAction = defineAction(
  {
    name: "remarks.mark_read",
    auth: requireUser,
    input: z.object({ submissionId: z.uuid() }),
  },
  async ({ submissionId }, { user }) => {
    const sub = await getSubmission(submissionId);
    if (!sub || !threadMember(partiesOf(sub), user))
      return failure("not_found");
    await markRemarksRead(sub.id, user.id);
    return ok();
  },
);
