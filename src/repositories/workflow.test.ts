import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  auditEvents,
  collationRequests,
  loginAttempts,
  people,
  remarks,
  sessions,
  setupTokens,
  submissions,
  users,
} from "@/db/schema";
import type { Db } from "@/lib/db";
import { sgtToday } from "@/lib/domain/deadline";
import type { TemplateField } from "@/lib/domain/fields";
import { errorMessage } from "@/lib/errors/catalog";
import { failure } from "@/lib/errors/result";
import { createTestDb } from "@/test/db";

import { createAccount } from "./accounts";
import { approveSubmissions, decideSubmission } from "./approvals";
import {
  bootstrapSuperAdmin,
  consumeSetupToken,
  findUserForLogin,
  findValidSetupToken,
  issueSetupToken,
  pruneExpiredSessions,
  pruneSetupTokens,
  recordFailedLoginAttempt,
} from "./auth";
import { processDueDeadlines } from "./deadlines";
import {
  createGroup,
  deleteGroup,
  getGroupWithMembers,
  groupNameTaken,
  listGroupsWithMembers,
  updateGroup,
} from "./groups";
import { addOfficers, launchRequest, listCopySources } from "./launch";
import { addRemark, listRemarks, markRemarksRead } from "./remarks";
import {
  deleteRequest,
  getRequestByRef,
  listMasterRows,
  listTracking,
} from "./requests";
import {
  getSubmission,
  listApproverQueue,
  listOfficerInbox,
  navCounts,
} from "./submissions";
import {
  createTemplate,
  deleteTemplate,
  getTemplate,
  listTemplates,
  updateTemplate,
} from "./templates";
import {
  saveSubmissionDetails,
  saveWorksheetValues,
  submitWorksheet,
} from "./worksheets";

let db: Db;
let close: () => Promise<void>;

const fields: TemplateField[] = [
  { id: "metric", name: "Metric", type: "text", required: true, options: [] },
  {
    id: "value",
    name: "Q4 Value",
    type: "number",
    required: true,
    options: [],
  },
  {
    id: "trend",
    name: "Trend",
    type: "dropdown",
    required: false,
    options: ["Up", "Down"],
  },
];

const pmo = { id: "", label: "Pat PMO" };
type Person = { personId: string; userId: string; name: string };
let sarah: Person;
let head: Person;
let faisal: Person;
let chen: Person;

async function makeAccount(name: string, handle: string, isPmo = false) {
  const created = await createAccount(null, {
    person: { name, email: `${handle}@example.gov.sg`, department: "HR" },
    isPmo,
  });
  if (!created.ok) throw new Error(created.message);
  const { userId } = created;
  await db
    .update(users)
    .set({ status: "active", passwordHash: "x" })
    .where(eq(users.id, userId));
  const [u] = await db
    .select({ personId: users.personId })
    .from(users)
    .where(eq(users.id, userId));
  return { userId, personId: u.personId, name };
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  const p = await makeAccount("Pat PMO", "pat", true);
  pmo.id = p.userId;
  sarah = await makeAccount("Sarah Tan", "sarah");
  head = await makeAccount("Head Lim", "head");
  faisal = await makeAccount("Deputy Director Faisal", "faisal");
  chen = await makeAccount("Director Chen", "chen");
});

afterAll(async () => close());

describe("accounts (7.2)", () => {
  it("bootstraps the super admin exactly once, as a person who signs in with their email", async () => {
    const admin = { name: "Kevin Saji", email: "kevin_k_saji@htx.gov.sg" };
    expect(await bootstrapSuperAdmin(admin, "hash")).toBe(true);
    expect(
      await bootstrapSuperAdmin({ name: "Other", email: "o@x.sg" }, "hash"),
    ).toBe(false);
    const found = await findUserForLogin(" Kevin_K_Saji@HTX.gov.sg ");
    expect(found).toMatchObject({
      ...admin,
      role: "super_admin",
    });
  });

  it("refuses a second account for a person, and a new person whose email is already in the directory", async () => {
    expect(
      await createAccount(null, { personId: sarah.personId, isPmo: false }),
    ).toEqual(failure("account_exists"));
    expect(
      await createAccount(null, {
        person: { name: "Dup", email: " PAT@example.gov.sg", department: null },
        isPmo: false,
      }),
    ).toMatchObject({ ok: false });
    // A directory entry with no account yet is activated with the email they already have.
    const [{ id: personId }] = await db
      .insert(people)
      .values({ name: "Directory Only", email: "directory@example.gov.sg" })
      .returning({ id: people.id });
    expect(await createAccount(null, { personId, isPmo: false })).toMatchObject(
      { ok: true, email: "directory@example.gov.sg" },
    );
  });

  it("activates a pending account through a one-time setup link", async () => {
    const created = await createAccount(null, {
      person: {
        name: "New Person",
        email: "newbie@example.gov.sg",
        department: null,
      },
      isPmo: false,
    });
    if (!created.ok) throw new Error(created.message);
    const { userId } = created;
    await issueSetupToken({
      userId,
      tokenHash: "old",
      purpose: "setup",
    });
    await issueSetupToken({
      userId,
      tokenHash: "tok",
      purpose: "setup",
    });
    expect(await findValidSetupToken("old")).toBeNull(); // superseded
    expect(await findValidSetupToken("tok")).not.toBeNull();
    expect(await consumeSetupToken("tok", "argon-hash")).not.toBeNull();
    expect(await consumeSetupToken("tok", "argon-hash")).toBeNull(); // one-time
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    expect(u.status).toBe("active");
  });
});

describe("collation workflow", () => {
  let templateId: string;
  let ref: string;
  let sarahSub: string;
  let groupId: string;
  /** officer name → their group member id */
  const member = new Map<string, string>();

  const launchOn = (
    template: string,
    officers: string[],
    over: Partial<Parameters<typeof launchRequest>[1]> = {},
  ) =>
    launchRequest(pmo, {
      name: "Product Metrics Collection",
      description: null,
      deadlineDate: "2099-12-31",
      approvalLevels: [{ name: "Head" }, { name: "DD" }, { name: "Director" }],
      groupId,
      memberIds: officers.map((o) => member.get(o)!),
      template: { kind: "existing", templateId: template },
      prefill: null,
      ...over,
    });

  const revisionOf = async (id: string) => (await getSubmission(id))!.revision;
  const actorOf = (p: Person) => ({ id: p.userId, label: p.name });
  const userOf = (p: Person) => ({
    personId: p.personId,
    role: "member" as const,
  });
  /** 3.2 / 4.2 — `who` autosaves the values at the worksheet's current revision. */
  const saveValues = async (id: string, who: Person, values: object) =>
    saveWorksheetValues(
      actorOf(who),
      id,
      userOf(who),
      values as never,
      await revisionOf(id),
    );
  /** 3.4 — Sarah saves her project and her approvers (by level). */
  const saveDetails = async (
    id: string,
    project: string | null,
    chain: (string | null)[],
  ) =>
    saveSubmissionDetails(
      id,
      userOf(sarah),
      { project, chain },
      await revisionOf(id),
    );
  const submitAs = async (id: string, who: Person) =>
    submitWorksheet(actorOf(who), id, userOf(who), await revisionOf(id));
  const decide = (
    id: string,
    who: Person,
    decision: "approve" | "return",
    remark: string | null = null,
  ) => decideSubmission(actorOf(who), id, userOf(who), decision, remark);
  const approverQueueOf = async (who: Person) =>
    (await listApproverQueue(who.personId, who.userId)).map((i) => i.id);
  const remarksFor = async (id: string, who: Person, canRemark = false) =>
    listRemarks((await getSubmission(id))!, { userId: who.userId, canRemark });

  it("creates a group of officers, each listed once (2.3)", async () => {
    const created = await createGroup(pmo, {
      name: "PMCs",
      description: null,
      members: [
        { person: { personId: sarah.personId } },
        {
          person: {
            name: "Bryan Koh",
            email: "bryan@example.gov.sg",
            department: "Ops",
          },
        },
        { person: { personId: faisal.personId } },
      ],
    });
    expect(created.ok).toBe(true);
    const [group] = await listGroupsWithMembers();
    groupId = group.id;
    for (const m of group.members) member.set(m.name, m.id);
    expect(group.members.map((m) => [m.name, m.email])).toEqual([
      ["Sarah Tan", "sarah@example.gov.sg"],
      ["Bryan Koh", "bryan@example.gov.sg"],
      ["Deputy Director Faisal", "faisal@example.gov.sg"],
    ]);
  });

  it("refuses an officer listed twice in a group, however they were added", async () => {
    expect(
      await createGroup(pmo, {
        name: "Twice",
        description: null,
        members: [
          { person: { personId: sarah.personId } },
          // A "new" person with Sarah's email is Sarah.
          {
            person: {
              name: "S. Tan",
              email: " SARAH@example.gov.sg",
              department: null,
            },
          },
        ],
      }),
    ).toMatchObject({
      ok: false,
      code: "group_member_repeated",
      message: errorMessage("group_member_repeated", { name: "S. Tan" }),
    });
    expect((await listGroupsWithMembers()).map((g) => g.name)).toEqual([
      "PMCs",
    ]);
  });

  it("launches to chosen members of the group with a frozen template copy (2.1)", async () => {
    const created = await createTemplate(pmo, {
      name: "Metrics",
      fields,
    });
    templateId = created.id;
    // A subset of the group: Sarah and Bryan, not Faisal.
    const launched = await launchOn(templateId, ["Sarah Tan", "Bryan Koh"]);
    expect(launched.ok).toBe(true);
    ref = launched.ok ? launched.ref : "";
    expect(ref).toMatch(/^req_/);

    // 1.5 — editing the template afterwards doesn't touch the launched request.
    const t = await getTemplate(templateId);
    await updateTemplate(pmo, templateId, {
      name: "Metrics",
      fields: fields.slice(0, 1),
      expectedRevision: t!.revision,
    });
    const request = await getRequestByRef(ref);
    expect(request!.fields).toHaveLength(3);
    expect(request).toMatchObject({ groupId, groupName: "PMCs" });

    // One worksheet per officer; the project and approver are theirs to set (3.4).
    const tracking = await listTracking(request!.id);
    expect(
      tracking.map((r) => [r.officerName, r.project, r.chain, r.status]),
    ).toEqual([
      ["Bryan Koh", null, [], "draft"],
      ["Sarah Tan", null, [], "draft"],
    ]);
    expect(request!.approvalLevels.map((l) => l.name)).toEqual([
      "Head",
      "DD",
      "Director",
    ]);
    sarahSub = tracking.find((r) => r.officerName === "Sarah Tan")!.id;
    expect((await getSubmission(sarahSub))!.values).toEqual({});
  });

  it("only launches to members of the chosen group, and an officer is in a request once (2.1)", async () => {
    const other = await createGroup(pmo, {
      name: "Other",
      description: null,
      members: [
        {
          person: {
            name: "Outsider",
            email: "outsider@example.gov.sg",
            department: null,
          },
        },
      ],
    });
    const otherGroup = (await listGroupsWithMembers()).find(
      (g) => g.name === "Other",
    )!;
    expect(other.ok).toBe(true);
    // A member id from a different group is refused, and so is selecting no one.
    expect(
      await launchOn(templateId, [], {
        memberIds: [otherGroup.members[0].id],
      }),
    ).toEqual(failure("recipients_not_in_group", { field: "memberIds" }));
    expect(await launchOn(templateId, [])).toEqual(
      failure("recipients_required", { field: "memberIds" }),
    );
    expect(
      await launchOn(templateId, ["Bryan Koh"], {
        groupId: crypto.randomUUID(),
      }),
    ).toEqual(failure("group_deleted"));

    // The database refuses a second worksheet for an officer in the same request.
    const request = await getRequestByRef(ref);
    const [first] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.requestId, request!.id));
    await expect(
      db.insert(submissions).values({
        requestId: request!.id,
        officerPersonId: first.officerPersonId,
      }),
    ).rejects.toThrow();
  });

  it("pre-fills from Excel rows only when the recipients are exactly its officers (2.7)", async () => {
    const { id: budget } = await createTemplate(pmo, {
      name: "Budget",
      fields,
    });
    const excel = (officers: string[]) => ({
      prefill: {
        kind: "excel" as const,
        fileName: "budget.xlsx",
        rows: officers.map((officer) => ({
          officer,
          values: { metric: `${officer} metric`, value: 1, trend: "Up" },
        })),
      },
    });

    // Exact: the file's PMC column names Sarah and Bryan, however it's spelled.
    const ok = await launchOn(budget, ["Sarah Tan", "Bryan Koh"], {
      ...excel(["sarah  tan", "Bryan Koh"]),
    });
    expect(ok.ok).toBe(true);
    const request = await getRequestByRef(ok.ok ? ok.ref : "");
    const subs = await listTracking(request!.id);
    const values = Object.fromEntries(
      await Promise.all(
        subs.map(async (t) => [
          t.officerName,
          (await getSubmission(t.id))!.values,
        ]),
      ),
    );
    expect(values).toEqual({
      "Sarah Tan": { metric: "sarah  tan metric", value: 1, trend: "Up" },
      "Bryan Koh": { metric: "Bryan Koh metric", value: 1, trend: "Up" },
    });

    // The file names someone who isn't a recipient.
    const missing = await launchOn(budget, ["Sarah Tan", "Bryan Koh"], {
      ...excel(["Sarah Tan", "Bryan Koh", "Nobody"]),
    });
    expect(missing).toMatchObject({ ok: false, code: "prefill_rejected" });
    expect(!missing.ok && missing.fieldErrors?.[""]).toContain(
      "Not a ticked recipient: Nobody",
    );

    // A recipient the file doesn't have.
    const surplus = await launchOn(budget, ["Sarah Tan", "Bryan Koh"], {
      ...excel(["Sarah Tan"]),
    });
    expect(!surplus.ok && surplus.fieldErrors?.[""]).toContain(
      "Not in budget.xlsx: Bryan Koh",
    );

    // Rows the template can't hold refuse the whole file.
    const bad = await launchOn(budget, ["Sarah Tan"], {
      prefill: {
        kind: "excel",
        fileName: "budget.xlsx",
        rows: [{ officer: "Sarah Tan", values: { value: "abc" } }],
      },
    });
    expect(bad).toMatchObject({
      ok: false,
      code: "prefill_rejected",
      message: errorMessage("prefill_rejected", { source: "budget.xlsx" }),
    });
    expect(
      !bad.ok && bad.fieldErrors?.[""]?.some((p) => p.startsWith("Sarah Tan:")),
    ).toBe(true);
  });

  it("saves a new template with the request, and leaves nothing behind when the launch is refused (2.1)", async () => {
    const before = (await listTemplates()).length;
    const refused = await launchOn(templateId, ["Sarah Tan", "Bryan Koh"], {
      template: { kind: "new", name: "Fresh", fields },
      prefill: {
        kind: "excel",
        fileName: "fresh.xlsx",
        rows: [{ officer: "Nobody", values: {} }],
      },
    });
    expect(refused.ok).toBe(false);
    expect(await listTemplates()).toHaveLength(before);

    const launched = await launchOn(templateId, ["Sarah Tan"], {
      name: "Fresh request",
      template: {
        kind: "new",
        name: "Fresh",
        fields,
        copiedFromTemplateId: templateId,
      },
    });
    expect(launched.ok).toBe(true);
    const fresh = (await listTemplates()).find((t) => t.name === "Fresh");
    expect(fresh).toMatchObject({ usedBy: 1 });

    // A name already in use is refused, and the launch with it.
    const dup = await launchOn(templateId, ["Sarah Tan"], {
      name: "Another",
      template: { kind: "new", name: "FRESH", fields },
    });
    expect(dup).toEqual(failure("template_name_taken"));
  });

  it("autosaves with a revision guard and validates on submit (3.2 / 3.4)", async () => {
    const rev0 = await revisionOf(sarahSub);
    // A required value left blank, plus a field the template doesn't have (dropped on save).
    // No project or approvers yet: a draft may be saved without them.
    const values = { metric: "Uptime", value: null, trend: "Up", ghost: "x" };
    expect((await saveValues(sarahSub, sarah, values)).ok).toBe(true);
    expect((await getSubmission(sarahSub))!.values).not.toHaveProperty("ghost");
    expect(
      await saveWorksheetValues(
        actorOf(sarah),
        sarahSub,
        userOf(sarah),
        values as never,
        rev0,
      ),
    ).toEqual(failure("worksheet_stale"));

    // 4.1 — nobody is named yet, so no approver lists the draft.
    expect(await approverQueueOf(head)).toEqual([]);

    // 3.4 — submitting needs the project and an approver at every level.
    expect(await submitAs(sarahSub, sarah)).toEqual(
      failure("submission_details_missing", {
        fieldErrors: {
          project: [errorMessage("project_required")],
          "chain.0": [errorMessage("approver_required", { level: "Head" })],
          "chain.1": [errorMessage("approver_required", { level: "DD" })],
          "chain.2": [errorMessage("approver_required", { level: "Director" })],
        },
      }),
    );
    // An approver can't be the officer, can't be at two levels, and needs an active account
    // (Bryan has none).
    const bryan = (await listGroupsWithMembers())
      .find((g) => g.id === groupId)!
      .members.find((m) => m.name === "Bryan Koh")!;
    for (const [chain, path, code] of [
      [[sarah.personId, null, null], "chain.0", "approver_is_self"],
      [[head.personId, head.personId, null], "chain.1", "approver_repeated"],
      [[bryan.personId, null, null], "chain.0", "approver_inactive"],
    ] as const)
      expect(await saveDetails(sarahSub, "HR Portal 2", [...chain])).toEqual(
        failure("approval_chain_invalid", {
          fieldErrors: { [path]: [errorMessage(code)] },
        }),
      );
    expect(
      (
        await saveDetails(sarahSub, " HR Portal 2 ", [
          head.personId,
          faisal.personId,
          chen.personId,
        ])
      ).ok,
    ).toBe(true);

    expect(await submitAs(sarahSub, sarah)).toEqual(
      failure("worksheet_has_issues", {
        params: { count: 1 },
        fieldErrors: { "values.value": ["Q4 Value is required"] },
      }),
    );

    // A draft remark is the officer's own until submitted (3.3).
    await addRemark(
      sarahSub,
      sarah.userId,
      "Latency is an estimate",
      (await getSubmission(sarahSub))!.turn,
    );
    await saveValues(sarahSub, sarah, {
      metric: "Uptime",
      value: 99,
      trend: "Up",
    });
    // 4.1 — once named, each approver lists the draft as with its officer; it opens only after
    // it is submitted (`viewerOf` needs a review round).
    expect(await approverQueueOf(head)).toEqual([sarahSub]);
    expect(await approverQueueOf(chen)).toEqual([sarahSub]);
    expect(
      (await listApproverQueue(head.personId, head.userId)).map((i) => ({
        status: i.status,
        reviewRound: i.reviewRound,
        groupName: i.groupName,
        values: i.values,
      })),
      // A draft's values never leave the database for an approver (4.1).
    ).toEqual([
      { status: "draft", reviewRound: 0, groupName: "PMCs", values: null },
    ]);
    expect((await navCounts(head.personId)).reviewing).toBe(0);
    expect((await navCounts(head.personId)).awaitingReview).toBe(0);
    // Taking an approver off the draft takes it off their list.
    expect(
      (
        await saveDetails(sarahSub, "HR Portal 2", [
          head.personId,
          faisal.personId,
          null,
        ])
      ).ok,
    ).toBe(true);
    expect(await approverQueueOf(chen)).toEqual([]);
    expect(
      (
        await saveDetails(sarahSub, "HR Portal 2", [
          head.personId,
          faisal.personId,
          chen.personId,
        ])
      ).ok,
    ).toBe(true);

    expect(await submitAs(sarahSub, sarah)).toEqual({
      ok: true,
      status: "in_review",
      level: "Head",
      resubmitted: false,
    });
    const sub = (await getSubmission(sarahSub))!;
    expect(sub).toMatchObject({
      project: "HR Portal 2",
      status: "in_review",
      currentLevel: 0,
      reviewRound: 1,
    });
    expect(sub.chain.map((c) => c.name)).toEqual([
      "Head Lim",
      "Deputy Director Faisal",
      "Director Chen",
    ]);
    expect(await remarksFor(sarahSub, head)).toHaveLength(1);
    // 4.1 — every approver in the chain sees it; only Head has it to decide.
    expect(await approverQueueOf(head)).toEqual([sarahSub]);
    expect(await approverQueueOf(chen)).toEqual([sarahSub]);
    expect((await navCounts(head.personId)).awaitingReview).toBe(1);
    expect((await navCounts(chen.personId)).awaitingReview).toBe(0);
    // 4.2 — once submitted, the list carries the values and the request's fields for the preview.
    const [queued] = await listApproverQueue(chen.personId, chen.userId);
    expect(queued.values).toMatchObject({ metric: "Uptime", value: 99 });
    expect(queued.fields).toEqual(fields);
  });

  it("passes level by level, and lets only the deciding approver edit and decide (4.2 / 4.4)", async () => {
    // The officer, and approvers at other levels, may not change it now.
    expect(await saveValues(sarahSub, sarah, { metric: "x" })).toEqual(
      failure("not_your_turn"),
    );
    expect(await saveValues(sarahSub, faisal, { metric: "x" })).toEqual(
      failure("not_your_turn"),
    );
    expect(await decide(sarahSub, chen, "approve")).toEqual(
      failure("not_your_turn"),
    );
    expect(await decide(sarahSub, { ...sarah }, "approve")).toEqual(
      failure("not_found"),
    );

    // Head corrects a value on their turn: saved, and audited with the field's name.
    expect(
      (
        await saveValues(sarahSub, head, {
          metric: "Uptime",
          value: 100,
          trend: "Up",
        })
      ).ok,
    ).toBe(true);
    expect(await getSubmission(sarahSub)).toMatchObject({
      values: { value: 100 },
      valuesEditedByName: "Head Lim",
    });
    const [edit] = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.action, "submission.edit"));
    expect(edit.summary).toBe(
      'Edited Sarah Tan\'s "Product Metrics Collection" as Head: Q4 Value',
    );

    expect(await decide(sarahSub, head, "approve")).toEqual({
      ok: true,
      status: "in_review",
      nextLevel: "DD",
    });
    const sub = (await getSubmission(sarahSub))!;
    expect(sub.currentLevel).toBe(1);
    expect(sub.chain.map((c) => c.approvedAt !== null)).toEqual([
      true,
      false,
      false,
    ]);
    expect((await navCounts(faisal.personId)).awaitingReview).toBe(1);
    expect((await navCounts(head.personId)).awaitingReview).toBe(0);
  });

  it("returns at DD, shares the reason, and resumes at DD on resubmission (4.3 / 3.6)", async () => {
    expect(await decide(sarahSub, faisal, "return", " ")).toEqual(
      failure("return_needs_remark", { field: "remark" }),
    );
    expect(
      await decide(sarahSub, faisal, "return", "Q4 value looks off"),
    ).toEqual({ ok: true, status: "returned", nextLevel: null });

    const officerView = await remarksFor(sarahSub, sarah, true);
    expect(officerView.map((r) => [r.author, r.body])).toEqual([
      [{ kind: "officer" }, "Latency is an estimate"],
      [{ kind: "approver", levelName: "DD" }, "Q4 value looks off"],
    ]);
    expect(await remarksFor(sarahSub, head)).toHaveLength(2);
    const inbox = await listOfficerInbox(sarah.personId, sarah.userId);
    expect(inbox.find((i) => i.id === sarahSub)).toMatchObject({
      status: "returned",
      currentLevel: 1,
      unreadRemarks: 1,
    });

    // 3.3 — a remark checked against a turn that has since ended is refused, not filed in a
    // turn its author does not hold.
    const returnedTurn = (await getSubmission(sarahSub))!.turn;
    expect(
      await addRemark(sarahSub, faisal.userId, "Too late", returnedTurn - 1),
    ).toEqual(failure("status_changed"));
    expect(
      (await remarksFor(sarahSub, faisal)).map((r) => r.body),
    ).not.toContain("Too late");

    // 3.4 — the approvers are fixed once submitted.
    expect(
      await saveDetails(sarahSub, "HR Portal 2", [
        chen.personId,
        faisal.personId,
        head.personId,
      ]),
    ).toEqual(failure("approval_chain_fixed", { field: "chain" }));

    expect(await submitAs(sarahSub, sarah)).toEqual({
      ok: true,
      status: "in_review",
      level: "DD",
      resubmitted: true,
    });
    const sub = (await getSubmission(sarahSub))!;
    expect(sub).toMatchObject({ currentLevel: 1, reviewRound: 2 });
    // Head's approval stands: it went straight back to DD.
    expect(sub.chain[0].approvedAt).not.toBeNull();
  });

  it("approves at the last level and lands the worksheet in the Master Worksheet (4.4 / 2.8)", async () => {
    expect(await decide(sarahSub, faisal, "approve")).toEqual({
      ok: true,
      status: "in_review",
      nextLevel: "Director",
    });
    expect(await decide(sarahSub, chen, "approve")).toEqual({
      ok: true,
      status: "approved",
      nextLevel: null,
    });
    const sub = (await getSubmission(sarahSub))!;
    // Worked out, not stored: the last level's approval.
    expect(sub.decidedAt).toBeInstanceOf(Date);
    expect(sub.decidedAt).toEqual(sub.chain.at(-1)!.approvedAt);
    expect(sub.chain.every((c) => c.approvedAt !== null)).toBe(true);
    const request = await getRequestByRef(ref);
    const master = await listMasterRows(request!.id);
    expect(
      master.map((m) => [m.officerName, m.project, m.values.value]),
    ).toEqual([["Sarah Tan", "HR Portal 2", 100]]);
    const [final] = await db
      .select()
      .from(auditEvents)
      .where(
        eq(
          auditEvents.summary,
          'Approved (final) Sarah Tan\'s "Product Metrics Collection" · HR Portal 2 as Director (3 of 3)',
        ),
      );
    expect(final).toBeDefined();
  });

  it("pre-fills from an earlier request on the same template, on exactly its officers (2.10)", async () => {
    const earlier = await listCopySources(templateId);
    expect(earlier).toEqual([
      expect.objectContaining({
        ref,
        groupId,
        approved: 1,
        officers: ["Bryan Koh", "Sarah Tan"],
      }),
    ]);
    const source = await getRequestByRef(ref);

    // Exact: the same two officers. Sarah's approved worksheet carries over by field id (the
    // template has since dropped two fields); Bryan's was never approved, so his starts blank.
    // Only the values carry over: each officer sets this request's project and AO again.
    const launched = await launchOn(templateId, ["Sarah Tan", "Bryan Koh"], {
      name: "Q+1",
      prefill: { kind: "request", requestId: source!.id },
    });
    expect(launched.ok).toBe(true);
    const next = await getRequestByRef(launched.ok ? launched.ref : "");
    const tracking = await listTracking(next!.id);
    const byOfficer = Object.fromEntries(
      await Promise.all(
        tracking.map(async (t) => [
          t.officerName,
          (await getSubmission(t.id))!.values,
        ]),
      ),
    );
    expect(byOfficer).toEqual({
      "Sarah Tan": { metric: "Uptime" },
      "Bryan Koh": {},
    });
    expect(tracking.map((t) => t.project)).toEqual([null, null]);

    // Not exact: a recipient missing, or one more than the earlier request had.
    const fewer = await launchOn(templateId, ["Sarah Tan"], {
      prefill: { kind: "request", requestId: source!.id },
    });
    expect(!fewer.ok && fewer.fieldErrors?.[""]).toContain(
      "Not a ticked recipient: Bryan Koh",
    );
    const more = await launchOn(
      templateId,
      ["Sarah Tan", "Bryan Koh", "Deputy Director Faisal"],
      { prefill: { kind: "request", requestId: source!.id } },
    );
    expect(!more.ok && more.fieldErrors?.[""]).toContain(
      "Not in Product Metrics Collection: Deputy Director Faisal",
    );

    // Only a request on this template can be a source.
    const unrelated = await createTemplate(pmo, {
      name: "Unrelated",
      fields,
    });
    const wrong = await launchOn(unrelated.id, ["Sarah Tan", "Bryan Koh"], {
      prefill: { kind: "request", requestId: source!.id },
    });
    expect(wrong).toEqual(failure("prefill_source_unavailable"));
    expect(await listCopySources(unrelated.id)).toEqual([]);
  });

  it("pre-fills a copied template from the earlier requests on the template it copies, by field name (2.10)", async () => {
    const [src] = await db
      .select({ id: collationRequests.id })
      .from(collationRequests)
      .where(eq(collationRequests.ref, ref));
    // The copy renames a column (so it starts blank), keeps the rest under fresh ids.
    const copied = fields.map((f) => ({
      ...f,
      id: `c_${f.id}`,
      name: f.id === "trend" ? "Direction" : f.name,
    }));
    const launched = await launchOn(templateId, ["Sarah Tan", "Bryan Koh"], {
      name: "Copy of Q",
      template: {
        kind: "new",
        name: "Metrics copy",
        fields: copied,
        copiedFromTemplateId: templateId,
      },
      prefill: { kind: "request", requestId: src.id },
    });
    expect(launched.ok).toBe(true);
    const request = await getRequestByRef(launched.ok ? launched.ref : "");
    const sarahRow = (await listTracking(request!.id)).find(
      (t) => t.officerName === "Sarah Tan",
    );
    const values = (await getSubmission(sarahRow!.id))!.values;
    expect(values).toMatchObject({ c_metric: expect.anything() });
    expect(values).not.toHaveProperty("c_trend");

    // A template that copies nothing has no earlier requests to pre-fill from.
    const orphan = await launchOn(templateId, ["Sarah Tan", "Bryan Koh"], {
      name: "Orphan",
      template: { kind: "new", name: "No history", fields },
      prefill: { kind: "request", requestId: src.id },
    });
    expect(orphan).toEqual(failure("prefill_source_unavailable"));
  });

  it("adds members of the request's own group before the deadline and auto-approves at the deadline (2.1 / 5.1)", async () => {
    const request = await getRequestByRef(ref);
    // Faisal is in the group but not the request; Sarah already has a worksheet in it.
    expect(
      await addOfficers(pmo, request!.id, [
        member.get("Deputy Director Faisal")!,
      ]),
    ).toEqual({ ok: true, added: 1 });
    expect(
      await addOfficers(pmo, request!.id, [member.get("Sarah Tan")!]),
    ).toEqual(
      failure("already_in_request", { params: { names: ["Sarah Tan"] } }),
    );
    const otherGroup = (await listGroupsWithMembers()).find(
      (g) => g.name === "Other",
    )!;
    expect(
      await addOfficers(pmo, request!.id, [otherGroup.members[0].id]),
    ).toEqual(failure("recipients_not_in_group", { field: "memberIds" }));

    // Faisal fills part of his worksheet but never names a project or approvers.
    const faisalSub = (await listTracking(request!.id)).find(
      (t) => t.officerName === "Deputy Director Faisal",
    )!;
    await saveValues(faisalSub.id, faisal, { metric: "Partial", value: null });

    // Move the deadline into the past, then sweep.
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await db
      .update(collationRequests)
      .set({ deadlineDate: sgtToday(yesterday) })
      .where(eq(collationRequests.id, request!.id));
    expect(await saveValues(faisalSub.id, faisal, {})).toEqual(
      failure("worksheet_deadline_passed"),
    ); // locked by time
    expect(
      await addOfficers(pmo, request!.id, [
        member.get("Deputy Director Faisal")!,
      ]),
    ).toEqual(failure("officers_after_deadline"));

    expect(await processDueDeadlines()).toEqual({
      requests: 1,
      autoApproved: 1,
      notSubmitted: 1,
    });
    expect(await processDueDeadlines()).toEqual({
      requests: 0,
      autoApproved: 0,
      notSubmitted: 0,
    }); // idempotent

    const statuses = Object.fromEntries(
      (await listTracking(request!.id)).map((t) => [t.officerName, t.status]),
    );
    expect(statuses).toEqual({
      "Sarah Tan": "approved",
      "Bryan Koh": "not_submitted",
      "Deputy Director Faisal": "auto_approved",
    });
    // Auto-approved when the sweep closed the request; not submitted has no decision time.
    const byName = new Map(
      (await listTracking(request!.id)).map((t) => [t.officerName, t.id]),
    );
    const [closed] = await db
      .select({ closedAt: collationRequests.closedAt })
      .from(collationRequests)
      .where(eq(collationRequests.id, request!.id));
    expect(
      (await getSubmission(byName.get("Deputy Director Faisal")!))!.decidedAt,
    ).toEqual(closed.closedAt);
    expect(
      (await getSubmission(byName.get("Bryan Koh")!))!.decidedAt,
    ).toBeNull();
    // Auto-approved without a project: it still lands in the Master Worksheet, project blank.
    const master = await listMasterRows(request!.id);
    expect(
      master.find((m) => m.officerName === "Deputy Director Faisal"),
    ).toMatchObject({
      project: null,
      values: { metric: "Partial", value: null },
    });

    const autoAudit = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.action, "submission.auto_approve"));
    expect(autoAudit[0]).toMatchObject({
      actorUserId: null,
      actorLabel: "System",
    });
  });

  it("keeps people records for uploaded members without accounts (7.2)", async () => {
    const [bryan] = await db
      .select()
      .from(people)
      .where(eq(people.name, "Bryan Koh"));
    expect(bryan.department).toBe("Ops");
    const [acct] = await db
      .select()
      .from(users)
      .where(eq(users.personId, bryan.id));
    expect(acct).toBeUndefined();
  });
});

describe("managing groups (2.11)", () => {
  const person = (personId: string) => ({ person: { personId } });
  const byName = async (name: string) =>
    (await listGroupsWithMembers()).find((g) => g.name === name)!;

  it("renames a group and replaces its members, in the new order", async () => {
    const created = await createGroup(pmo, {
      name: "Swap",
      description: null,
      members: [person(sarah.personId), person(faisal.personId)],
    });
    if (!created.ok) throw new Error(created.message);

    const updated = await updateGroup(pmo, created.id, {
      name: "Swapped",
      description: "Now swapped",
      members: [
        person(faisal.personId),
        person(sarah.personId),
        {
          person: {
            name: "Nicole Chua",
            email: "nicole@example.gov.sg",
            department: "Border Ops",
          },
        },
      ],
    });
    expect(updated).toEqual({ ok: true, id: created.id });

    const group = (await getGroupWithMembers(created.id))!;
    expect(group).toMatchObject({
      name: "Swapped",
      description: "Now swapped",
    });
    expect(group.members.map((m) => m.name)).toEqual([
      "Deputy Director Faisal",
      "Sarah Tan",
      "Nicole Chua",
    ]);
    const [audit] = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.action, "group.update"));
    expect(audit).toMatchObject({
      entityId: created.id,
      actorLabel: "Pat PMO",
    });
  });

  it("refuses an update that breaks a group rule, and leaves the group as it was", async () => {
    const group = await byName("Swapped");
    const refused = await updateGroup(pmo, group.id, {
      name: "Broken",
      description: null,
      members: [person(sarah.personId), person(sarah.personId)],
    });
    expect(refused.ok).toBe(false);
    expect(await byName("Swapped")).toMatchObject({
      id: group.id,
      members: group.members,
    });
    expect(
      await updateGroup(pmo, crypto.randomUUID(), {
        name: "Nobody",
        description: null,
        members: [person(sarah.personId)],
      }),
    ).toEqual(failure("not_found"));
  });

  it("lets a group keep its own name but not take another group's", async () => {
    const group = await byName("Swapped");
    expect(await groupNameTaken("swapped", group.id)).toBe(false);
    expect(await groupNameTaken("swapped")).toBe(true);
    expect(await groupNameTaken("Swapped", crypto.randomUUID())).toBe(true);
  });

  it("deletes a request with its worksheets and remarks (2.12)", async () => {
    const group = await byName("Swapped");
    const template = await createTemplate(pmo, {
      name: "Request delete test",
      fields,
    });
    const launched = await launchRequest(pmo, {
      name: "To be deleted",
      description: null,
      deadlineDate: "2099-12-31",
      approvalLevels: [{ name: "Approving Officer" }],
      groupId: group.id,
      memberIds: group.members.map((m) => m.id),
      template: { kind: "existing", templateId: template.id },
      prefill: null,
    });
    if (!launched.ok) throw new Error(launched.message);
    const request = (await getRequestByRef(launched.ref))!;
    const [worksheet] = await listTracking(request.id);
    await addRemark(
      worksheet.id,
      pmo.id,
      "A remark",
      (await getSubmission(worksheet.id))!.turn,
    );

    const deleted = await deleteRequest(pmo, launched.ref);
    expect(deleted).toEqual({ ok: true, name: "To be deleted" });
    expect(await getRequestByRef(launched.ref)).toBeNull();
    const worksheets = await db
      .select()
      .from(submissions)
      .where(eq(submissions.requestId, request.id));
    expect(worksheets).toHaveLength(0);
    expect(
      await db
        .select()
        .from(remarks)
        .where(eq(remarks.submissionId, worksheet.id)),
    ).toHaveLength(0);
    expect(await getTemplate(template.id)).not.toBeNull();
    const [audit] = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.action, "request.delete"));
    expect(audit.summary).toBe(
      `Deleted "To be deleted" (${launched.ref}) with ${group.members.length} worksheet(s), 0 approved`,
    );
    expect(await deleteRequest(pmo, launched.ref)).toEqual(
      failure("not_found"),
    );
  });

  it("deletes a template but keeps the requests launched with it (1.7)", async () => {
    const group = await byName("Swapped");
    const template = await createTemplate(pmo, {
      name: "Template delete test",
      fields,
    });
    const launched = await launchRequest(pmo, {
      name: "Launched before the template went",
      description: null,
      deadlineDate: "2099-12-31",
      approvalLevels: [{ name: "Approving Officer" }],
      groupId: group.id,
      memberIds: group.members.map((m) => m.id),
      template: { kind: "existing", templateId: template.id },
      prefill: null,
    });
    if (!launched.ok) throw new Error(launched.message);
    expect((await getTemplate(template.id))?.usedBy).toBe(1);

    expect(await deleteTemplate(pmo, template.id)).toEqual({
      ok: true,
      name: "Template delete test",
    });
    expect(await getTemplate(template.id)).toBeNull();
    const request = (await getRequestByRef(launched.ref))!;
    expect(request.templateId).toBeNull();
    expect(request.templateName).toBe("Template delete test");
    expect(request.fields).toEqual(fields);
    expect(await listTracking(request.id)).toHaveLength(group.members.length);
    const [audit] = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.action, "template.delete"));
    expect(audit.summary).toBe(
      'Deleted template "Template delete test", used by 1 request(s)',
    );
    expect(await deleteTemplate(pmo, template.id)).toEqual(
      failure("not_found"),
    );
  });

  it("deletes a group but keeps the worksheets of a request launched from it", async () => {
    const group = await byName("Swapped");
    const template = await createTemplate(pmo, {
      name: "Delete test",
      fields,
    });
    const launched = await launchRequest(pmo, {
      name: "Launched before delete",
      description: null,
      deadlineDate: "2099-12-31",
      approvalLevels: [{ name: "Approving Officer" }],
      groupId: group.id,
      memberIds: group.members.map((m) => m.id),
      template: { kind: "existing", templateId: template.id },
      prefill: null,
    });
    if (!launched.ok) throw new Error(launched.message);

    expect(await deleteGroup(pmo, group.id)).toEqual({ ok: true });
    expect(await getGroupWithMembers(group.id)).toBeNull();

    const request = (await getRequestByRef(launched.ref))!;
    expect(request.groupId).toBeNull();
    expect(await listTracking(request.id)).toHaveLength(3);
    expect(await deleteGroup(pmo, group.id)).toEqual(failure("not_found"));
    const [audit] = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.action, "group.delete"));
    expect(audit.summary).toBe('Deleted group "Swapped"');
  });
});

describe("approving several at once from the review list (4.4)", () => {
  it("approves those at the approver's level and skips the rest with the reason", async () => {
    const officers = [
      await makeAccount("Officer One", "one"),
      await makeAccount("Officer Two", "two"),
      await makeAccount("Officer Three", "three"),
    ];
    const actorOf = (p: Person) => ({ id: p.userId, label: p.name });
    const userOf = (p: Person) => ({
      personId: p.personId,
      role: "member" as const,
    });
    const group = await createGroup(pmo, {
      name: "Bulk",
      description: null,
      members: officers.map((o) => ({ person: { personId: o.personId } })),
    });
    if (!group.ok) throw new Error(group.message);
    const members = (await listGroupsWithMembers()).find(
      (g) => g.name === "Bulk",
    )!.members;
    const template = await createTemplate(pmo, {
      name: "Bulk approval",
      fields,
    });

    /** Launches a request to `who`, fills and submits each worksheet with `chain` as approvers. */
    const launchAndSubmit = async (
      name: string,
      levels: string[],
      chain: Person[],
      who: Person[],
    ) => {
      const launched = await launchRequest(pmo, {
        name,
        description: null,
        deadlineDate: "2099-12-31",
        approvalLevels: levels.map((l) => ({ name: l })),
        groupId: group.id,
        memberIds: who.map((o) => members.find((m) => m.name === o.name)!.id),
        template: { kind: "existing", templateId: template.id },
        prefill: null,
      });
      if (!launched.ok) throw new Error(launched.message);
      const request = (await getRequestByRef(launched.ref))!;
      const ids: Record<string, string> = {};
      for (const t of await listTracking(request.id)) {
        const officer = who.find((o) => o.name === t.officerName)!;
        const rev = async () => (await getSubmission(t.id))!.revision;
        await saveWorksheetValues(
          actorOf(officer),
          t.id,
          userOf(officer),
          { metric: "Uptime", value: 99 } as never,
          await rev(),
        );
        await saveSubmissionDetails(
          t.id,
          userOf(officer),
          {
            project: `${officer.name} project`,
            chain: chain.map((c) => c.personId),
          },
          await rev(),
        );
        const submitted = await submitWorksheet(
          actorOf(officer),
          t.id,
          userOf(officer),
          await rev(),
        );
        if (!submitted.ok) throw new Error(submitted.message);
        ids[officer.name] = t.id;
      }
      return { request, ids };
    };

    const [one, two, three] = officers;
    // Head then DD: one and two wait at Head; three has moved on to DD.
    const twoLevel = await launchAndSubmit(
      "Bulk two levels",
      ["Head", "DD"],
      [head, faisal],
      [one, two, three],
    );
    expect(
      (
        await decideSubmission(
          actorOf(head),
          twoLevel.ids["Officer Three"],
          userOf(head),
          "approve",
          null,
        )
      ).ok,
    ).toBe(true);
    // Head is the only level: approving is final.
    const oneLevel = await launchAndSubmit(
      "Bulk one level",
      ["Head"],
      [head],
      [one],
    );
    // Past its deadline, not yet swept.
    const late = await launchAndSubmit("Bulk late", ["Head"], [head], [two]);
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await db
      .update(collationRequests)
      .set({ deadlineDate: sgtToday(yesterday) })
      .where(eq(collationRequests.id, late.request.id));

    const movedOn = twoLevel.ids["Officer Three"];
    const before = (await getSubmission(movedOn))!.revision;
    const unknown = "00000000-0000-4000-8000-000000000000";
    const result = await approveSubmissions(actorOf(head), userOf(head), [
      twoLevel.ids["Officer One"],
      twoLevel.ids["Officer One"], // sent twice, approved once
      twoLevel.ids["Officer Two"],
      movedOn,
      oneLevel.ids["Officer One"],
      late.ids["Officer Two"],
      unknown,
    ]);

    const byId = <T extends { id: string }>(rows: T[]) =>
      [...rows].sort((a, b) => a.id.localeCompare(b.id));
    expect(byId(result.approved)).toEqual(
      byId([
        { id: twoLevel.ids["Officer One"], nextLevel: "DD" },
        { id: twoLevel.ids["Officer Two"], nextLevel: "DD" },
        { id: oneLevel.ids["Officer One"], nextLevel: null },
      ]),
    );
    expect(byId(result.skipped)).toEqual(
      byId([
        { id: movedOn, code: "not_your_turn" },
        { id: late.ids["Officer Two"], code: "submission_auto_approved" },
        { id: unknown, code: "not_found" },
      ]),
    );

    // Each moved on exactly as if approved one by one.
    expect(await getSubmission(twoLevel.ids["Officer One"])).toMatchObject({
      status: "in_review",
      currentLevel: 1,
    });
    expect((await navCounts(faisal.personId)).awaitingReview).toBe(3);
    const final = (await getSubmission(oneLevel.ids["Officer One"]))!;
    expect(final.status).toBe("approved");
    expect(final.decidedAt).not.toBeNull();
    expect(
      (await listMasterRows(oneLevel.request.id)).map((m) => m.officerName),
    ).toEqual(["Officer One"]);
    // Skipped worksheets are untouched.
    expect((await getSubmission(movedOn))!.revision).toBe(before);
    expect((await getSubmission(late.ids["Officer Two"]))!.status).toBe(
      "in_review",
    );

    // 7.4 — one audit event per approval, marked as approved in bulk.
    const bulk = await db
      .select()
      .from(auditEvents)
      .where(sql`${auditEvents.details} ->> 'bulk' = 'true'`);
    expect(bulk.map((e) => e.entityId).sort()).toEqual(
      result.approved.map((a) => a.id).sort(),
    );
    expect(bulk.every((e) => e.action === "submission.approve")).toBe(true);

    // 4.1 — the review list names each request's group, and still lists its worksheets after the
    // group is deleted.
    const bulkRefs = new Set(
      [twoLevel, oneLevel, late].map((r) => r.request.ref),
    );
    const queuedFromBulk = async () =>
      (await listApproverQueue(head.personId, head.userId)).filter((i) =>
        bulkRefs.has(i.requestRef),
      );
    expect(new Set((await queuedFromBulk()).map((i) => i.groupName))).toEqual(
      new Set(["Bulk"]),
    );
    expect(await deleteGroup(pmo, group.id)).toEqual({ ok: true });
    const orphaned = await queuedFromBulk();
    expect(orphaned).toHaveLength(5);
    expect(orphaned.every((i) => i.groupName === null)).toBe(true);
  });
});

describe("scheduled housekeeping (7.1, 7.2)", () => {
  it("removes expired sessions and old setup links that can no longer be used", async () => {
    const [user] = await db.select({ id: users.id }).from(users).limit(1);
    const hourAgo = sql`now() - interval '1 hour'`;
    const longAgo = sql`now() - interval '40 days'`;
    await db.insert(sessions).values([
      {
        id: "expired",
        userId: user.id,
        expiresAt: sql`now() - interval '1 minute'`,
        createdAt: hourAgo,
      },
      {
        id: "live",
        userId: user.id,
        expiresAt: sql`now() + interval '1 hour'`,
      },
    ]);
    await db.delete(setupTokens).where(eq(setupTokens.userId, user.id));
    await db.insert(setupTokens).values([
      // Old and used, old and expired: removed. Recent and used: kept for a while. Open: kept.
      {
        tokenHash: "old-used",
        userId: user.id,
        purpose: "setup",
        createdAt: longAgo,
        expiresAt: sql`now() - interval '37 days'`,
        usedAt: sql`now() - interval '39 days'`,
      },
      {
        tokenHash: "old-expired",
        userId: user.id,
        purpose: "reset",
        createdAt: longAgo,
        expiresAt: sql`now() - interval '37 days'`,
        usedAt: sql`now() - interval '38 days'`,
      },
      {
        tokenHash: "recent-used",
        userId: user.id,
        purpose: "reset",
        createdAt: hourAgo,
        expiresAt: sql`now() + interval '1 day'`,
        usedAt: sql`now()`,
      },
      {
        tokenHash: "open",
        userId: user.id,
        purpose: "reset",
        expiresAt: sql`now() + interval '1 day'`,
      },
    ]);

    await pruneExpiredSessions();
    await pruneSetupTokens(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));

    const left = await db
      .select({ id: sessions.id })
      .from(sessions)
      .where(eq(sessions.userId, user.id));
    expect(left.map((s) => s.id)).toContain("live");
    expect(left.map((s) => s.id)).not.toContain("expired");
    const tokens = await db
      .select({ hash: setupTokens.tokenHash })
      .from(setupTokens)
      .where(eq(setupTokens.userId, user.id));
    expect(tokens.map((t) => t.hash).sort()).toEqual(["open", "recent-used"]);
  });

  it("records failed sign-ins only", async () => {
    await recordFailedLoginAttempt("203.0.113.9");
    const rows = await db
      .select()
      .from(loginAttempts)
      .where(eq(loginAttempts.ip, "203.0.113.9"));
    expect(rows).toHaveLength(1);
  });
});

describe("unread remarks follow turns, not times (3.5)", () => {
  it("counts a remark shared after the reader last looked, even if written before", async () => {
    const officer = await makeAccount("Officer Unread", "unread.officer");
    const head = await makeAccount("Head Unread", "unread.head");
    const actorOf = (p: Person) => ({ id: p.userId, label: p.name });
    const userOf = (p: Person) => ({
      personId: p.personId,
      role: "member" as const,
    });
    const group = await createGroup(pmo, {
      name: "Unread",
      description: null,
      members: [{ person: { personId: officer.personId } }],
    });
    if (!group.ok) throw new Error(group.message);
    const [member] = (await listGroupsWithMembers()).find(
      (g) => g.name === "Unread",
    )!.members;
    const template = await createTemplate(pmo, { name: "Unread", fields });
    const launched = await launchRequest(pmo, {
      name: "Unread",
      description: null,
      deadlineDate: "2099-12-31",
      approvalLevels: [{ name: "Head" }],
      groupId: group.id,
      memberIds: [member.id],
      template: { kind: "existing", templateId: template.id },
      prefill: null,
    });
    if (!launched.ok) throw new Error(launched.message);
    const [t] = await listTracking((await getRequestByRef(launched.ref))!.id);
    const sub = async () => (await getSubmission(t.id))!;
    const saved = await saveWorksheetValues(
      actorOf(officer),
      t.id,
      userOf(officer),
      { metric: "Uptime", value: 99 } as never,
      (await sub()).revision,
    );
    if (!saved.ok) throw new Error(saved.message);
    await saveSubmissionDetails(
      t.id,
      userOf(officer),
      { project: "P", chain: [head.personId] },
      saved.revision,
    );
    await submitWorksheet(
      actorOf(officer),
      t.id,
      userOf(officer),
      (await sub()).revision,
    );

    // Head writes a note during their turn (private), then the officer opens the thread.
    await addRemark(
      t.id,
      head.userId,
      "Checking the figure",
      (await sub()).turn,
    );
    await markRemarksRead(t.id, officer.userId);
    const unread = async () =>
      (await listOfficerInbox(officer.personId, officer.userId)).find(
        (i) => i.id === t.id,
      )!.unreadRemarks;
    expect(await unread()).toBe(0);

    // Returning shares both the earlier note and the reason: both are new to the officer.
    await decideSubmission(
      actorOf(head),
      t.id,
      userOf(head),
      "return",
      "Please recheck",
    );
    expect(await unread()).toBe(2);
    await markRemarksRead(t.id, officer.userId);
    expect(await unread()).toBe(0);
  });
});
