import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";

import {
  collationRequests,
  people,
  submissionApprovers,
  submissions,
  users,
} from "@/db/schema";
import { getDb, type Tx } from "@/lib/db";
import {
  type AccessUser,
  threadMember,
  type Viewer,
  viewerOf,
  type WorksheetAccess,
  worksheetAccess,
} from "@/lib/domain/access";
import { chainRuleIssues } from "@/lib/domain/approval-levels";
import { submit } from "@/lib/domain/review";
import {
  hasValues,
  pickFieldValues,
  validateValues,
  valuePath,
  type WorksheetValues,
} from "@/lib/domain/worksheet";
import { type ErrorCode, errorMessage } from "@/lib/errors/catalog";
import {
  type ActionFailure,
  failure,
  type FieldErrors,
} from "@/lib/errors/result";

import { type Actor, recordAudit } from "./audit";
import { loadChains, partiesOf } from "./submissions";

/** Writes to a worksheet's values and details, and submitting it (3.2, 3.4, 3.6, 4.2). */

type Saved = { ok: true; revision: number } | ActionFailure;

/** The field-error path of the approver picked for a level (`chain.0`, `chain.1` …). */
const chainPath = (level: number) => `chain.${level}`;

/**
 * Locks a worksheet for a write and works out what `user` may do on it, as the party `as` (the
 * officer, or anyone in the thread). Refuses a worksheet that is not theirs, one past its
 * deadline, and a write made on top of a newer revision.
 */
async function lockForWrite(
  tx: Tx,
  id: string,
  user: AccessUser,
  as: "officer" | "participant",
  expectedRevision: number,
) {
  const [row] = await tx
    .select({
      id: submissions.id,
      status: submissions.status,
      currentLevel: submissions.currentLevel,
      reviewRound: submissions.reviewRound,
      revision: submissions.revision,
      values: submissions.values,
      project: submissions.project,
      officerPersonId: submissions.officerPersonId,
      officerName: people.name,
      fields: collationRequests.fields,
      approvalLevels: collationRequests.approvalLevels,
      deadlineAt: collationRequests.deadlineAt,
      requestName: collationRequests.name,
    })
    .from(submissions)
    .innerJoin(
      collationRequests,
      eq(collationRequests.id, submissions.requestId),
    )
    .innerJoin(people, eq(people.id, submissions.officerPersonId))
    .where(eq(submissions.id, id))
    .for("update", { of: submissions });
  if (!row) return failure("not_found");
  const chain = (await loadChains(tx, [id])).get(id) ?? [];
  const parties = partiesOf({ ...row, chain });
  const viewer: Viewer | null =
    as === "officer"
      ? viewerOf(parties, user, "officer")
      : threadMember(parties, user);
  if (!viewer) return failure("not_found");
  if (parties.deadlinePassed) return failure("worksheet_deadline_passed");
  if (row.revision !== expectedRevision) return failure("worksheet_stale");
  const access = worksheetAccess(parties, viewer);
  return { ok: true as const, row, chain, parties, viewer, access };
}

/** Refuses a write the viewer may not make now: it is someone else's turn. */
function allowed(
  access: WorksheetAccess,
  what: keyof WorksheetAccess,
): ActionFailure | null {
  return access[what] ? null : failure("not_your_turn");
}

/**
 * 3.2 / 4.2 — autosave of the values, by the officer while the worksheet is with them or by the
 * approver whose turn it is. An approver's edits are audited, naming the fields they changed.
 */
export async function saveWorksheetValues(
  actor: NonNullable<Actor>,
  id: string,
  user: AccessUser,
  values: WorksheetValues,
  expectedRevision: number,
): Promise<Saved> {
  return getDb().transaction(async (tx) => {
    const locked = await lockForWrite(
      tx,
      id,
      user,
      "participant",
      expectedRevision,
    );
    if (!locked.ok) return locked;
    const { row, viewer } = locked;
    const refused = allowed(locked.access, "canEditValues");
    if (refused) return refused;
    const clean = pickFieldValues(values, row.fields);
    const [updated] = await tx
      .update(submissions)
      .set({
        values: clean,
        valuesEditedAt: sql`now()`,
        valuesEditedById: actor.id,
        revision: sql`${submissions.revision} + 1`,
      })
      .where(eq(submissions.id, id))
      .returning({ revision: submissions.revision });
    if (viewer.kind === "approver") {
      const changed = row.fields.filter(
        (f) =>
          JSON.stringify(row.values[f.id] ?? null) !==
          JSON.stringify(clean[f.id] ?? null),
      );
      const level =
        row.currentLevel === null ? null : row.approvalLevels[row.currentLevel];
      if (changed.length > 0)
        await recordAudit(tx, {
          actor,
          action: "submission.edit",
          entityType: "submission",
          entityId: id,
          summary: `Edited ${row.officerName}'s "${row.requestName}"${level ? ` as ${level.name}` : ""}: ${changed.map((f) => f.name).join(", ")}`,
          details: { fields: changed.map((f) => f.id) },
        });
    }
    return { ok: true, revision: updated.revision };
  });
}

/** Refuses approvers who cannot approve: each must hold an active account (3.4). */
async function inactiveApprovers(
  tx: Tx,
  chain: readonly (string | null)[],
): Promise<FieldErrors> {
  const chosen = chain.filter((p): p is string => Boolean(p));
  if (chosen.length === 0) return {};
  const active = new Set(
    (
      await tx
        .select({ personId: users.personId })
        .from(users)
        .where(and(inArray(users.personId, chosen), eq(users.status, "active")))
    ).map((u) => u.personId),
  );
  const errors: FieldErrors = {};
  chain.forEach((personId, level) => {
    if (personId && !active.has(personId))
      errors[chainPath(level)] = [errorMessage("approver_inactive")];
  });
  return errors;
}

const CHAIN_RULE_CODES = {
  self: "approver_is_self",
  repeated: "approver_repeated",
} as const satisfies Record<string, ErrorCode>;

/**
 * 3.4 — the officer's project and approval chain, saved with the draft. The chain may be partly
 * chosen until submitting, and is fixed once the worksheet has first been submitted, so a returned
 * worksheet goes back to the same approvers.
 */
export async function saveSubmissionDetails(
  id: string,
  user: AccessUser,
  details: { project: string | null; chain: (string | null)[] },
  expectedRevision: number,
): Promise<Saved> {
  return getDb().transaction(async (tx) => {
    const locked = await lockForWrite(
      tx,
      id,
      user,
      "officer",
      expectedRevision,
    );
    if (!locked.ok) return locked;
    const { row, chain, access } = locked;
    const refused = allowed(access, "canEditDetails");
    if (refused) return refused;

    const levels = row.approvalLevels.length;
    const wanted = Array.from(
      { length: levels },
      (_, level) => details.chain[level] ?? null,
    );
    const current = Array.from(
      { length: levels },
      (_, level) => chain.find((c) => c.level === level)?.personId ?? null,
    );
    const chainChanged = wanted.some((p, level) => p !== current[level]);
    if (chainChanged) {
      if (!access.canEditChain)
        return failure("approval_chain_fixed", { field: "chain" });
      const errors: FieldErrors = {};
      for (const issue of chainRuleIssues(wanted, levels, row.officerPersonId))
        if (issue.rule !== "missing")
          errors[chainPath(issue.level)] = [
            errorMessage(CHAIN_RULE_CODES[issue.rule]),
          ];
      Object.assign(errors, await inactiveApprovers(tx, wanted));
      if (Object.keys(errors).length > 0)
        return failure("approval_chain_invalid", { fieldErrors: errors });
      await tx
        .delete(submissionApprovers)
        .where(eq(submissionApprovers.submissionId, id));
      const links = wanted.flatMap((personId, level) =>
        personId ? [{ submissionId: id, level, personId }] : [],
      );
      if (links.length > 0) await tx.insert(submissionApprovers).values(links);
    }

    const [updated] = await tx
      .update(submissions)
      .set({
        project: details.project?.trim() || null,
        revision: sql`${submissions.revision} + 1`,
      })
      .where(eq(submissions.id, id))
      .returning({ revision: submissions.revision });
    return { ok: true, revision: updated.revision };
  });
}

/**
 * 3.4 / 3.6 — submit or resubmit, as saved: the values complete and valid, the project named and
 * an active approver at every level. A draft goes to the first level; a returned worksheet back to
 * the level that returned it (4.3).
 */
export async function submitWorksheet(
  actor: NonNullable<Actor>,
  id: string,
  user: AccessUser,
  expectedRevision: number,
): Promise<
  | { ok: true; status: "in_review"; level: string; resubmitted: boolean }
  | ActionFailure
> {
  return getDb().transaction(async (tx) => {
    const locked = await lockForWrite(
      tx,
      id,
      user,
      "officer",
      expectedRevision,
    );
    if (!locked.ok) return locked;
    const { row, chain, parties } = locked;
    const refused = allowed(locked.access, "canEditDetails");
    if (refused) return refused;

    const levels = row.approvalLevels;
    const chosen = levels.map(
      (_, level) => chain.find((c) => c.level === level)?.personId ?? null,
    );
    const missing: FieldErrors = {};
    if (!row.project) missing.project = [errorMessage("project_required")];
    for (const issue of chainRuleIssues(
      chosen,
      levels.length,
      row.officerPersonId,
    ))
      missing[chainPath(issue.level)] = [
        issue.rule === "missing"
          ? errorMessage("approver_required", {
              level: levels[issue.level].name,
            })
          : errorMessage(CHAIN_RULE_CODES[issue.rule]),
      ];
    Object.assign(missing, await inactiveApprovers(tx, chosen));
    if (Object.keys(missing).length > 0)
      return failure("submission_details_missing", { fieldErrors: missing });

    if (!hasValues(row.values, row.fields)) return failure("worksheet_empty");
    const issues = validateValues(row.fields, row.values, {
      requireFilled: true,
    });
    if (issues.length) {
      const fieldErrors: FieldErrors = {};
      for (const issue of issues)
        (fieldErrors[valuePath(issue.fieldId)] ??= []).push(issue.message);
      return failure("worksheet_has_issues", {
        params: { count: issues.length },
        fieldErrors,
      });
    }

    const t = submit(parties.state);
    if (!t.ok) return failure("status_changed");
    await tx
      .update(submissions)
      .set({
        status: t.next.status,
        currentLevel: t.next.currentLevel,
        reviewRound: t.next.round,
        revision: sql`${submissions.revision} + 1`,
        turnStartedAt: sql`now()`,
        lastSubmittedAt: sql`now()`,
        firstSubmittedAt: sql`coalesce(${submissions.firstSubmittedAt}, now())`,
      })
      .where(eq(submissions.id, id));
    const resubmitted = t.next.round > 1;
    const level = levels[t.next.currentLevel ?? 0].name;
    await recordAudit(tx, {
      actor,
      action: resubmitted ? "submission.resubmit" : "submission.submit",
      entityType: "submission",
      entityId: id,
      summary: `${resubmitted ? "Resubmitted" : "Submitted"} "${row.requestName}" · ${row.project} to ${level}`,
      details: { level: t.next.currentLevel },
    });
    return { ok: true, status: "in_review", level, resubmitted };
  });
}
