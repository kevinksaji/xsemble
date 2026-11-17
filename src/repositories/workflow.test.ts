import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  auditEvents,
  collationRequests,
  people,
  remarks,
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
import { decideSubmission } from "./approvals";
import {
  bootstrapSuperAdmin,
  consumeSetupToken,
  findUserForLogin,
  findValidSetupToken,
  issueSetupToken,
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
import { addRemark, listRemarks } from "./remarks";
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
} from "./submissions";
import {
  createTemplate,
  deleteTemplate,
  getTemplate,
  listTemplates,
  updateTemplate,
} from "./templates";
import { saveWorksheetValues, submitWorksheet } from "./worksheets";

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
let sarah: { personId: string; userId: string };
let chen: { personId: string; userId: string };
let faisal: { personId: string; userId: string };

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
  return { userId, personId: u.personId };
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  const p = await makeAccount("Pat PMO", "pat", true);
  pmo.id = p.userId;
  sarah = await makeAccount("Sarah Tan", "sarah");
  chen = await makeAccount("Director Chen", "chen");
  faisal = await makeAccount("Deputy Director Faisal", "faisal");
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
      isSuperAdmin: true,
      isPmo: false,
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
      createdById: null,
    });
    await issueSetupToken({
      userId,
      tokenHash: "tok",
      purpose: "setup",
      createdById: null,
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
      groupId,
      memberIds: officers.map((o) => member.get(o)!),
      template: { kind: "existing", templateId: template },
      prefill: null,
      ...over,
    });

  /** What Sarah saves: her values, her project and her Approving Officer (3.4). */
  const sarahDraft = (
    values: Record<string, unknown>,
    over: { project?: string | null; approverPersonId?: string | null } = {},
  ) => ({
    values: values as never,
    project: "HR Portal 2",
    approverPersonId: chen.personId,
    ...over,
  });
  const revisionOf = async (id: string) => (await getSubmission(id))!.revision;
  const asSarah = () => ({ id: sarah.userId, label: "Sarah Tan" });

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
      expectedVersion: t!.version,
    });
    const request = await getRequestByRef(ref);
    expect(request!.fields).toHaveLength(3);
    expect(request).toMatchObject({ groupId, groupName: "PMCs" });

    // One worksheet per officer; the project and approver are theirs to set (3.4).
    const tracking = await listTracking(request!.id);
    expect(
      tracking.map((r) => [r.officerName, r.project, r.approverName, r.status]),
    ).toEqual([
      ["Bryan Koh", null, null, "draft"],
      ["Sarah Tan", null, null, "draft"],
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
    // No project or approver yet: a draft may be saved without them.
    const values = { metric: "Uptime", value: null, trend: "Up", ghost: "x" };
    const saved = await saveWorksheetValues(
      sarahSub,
      sarah.personId,
      sarahDraft(values, { project: null, approverPersonId: null }),
      rev0,
    );
    expect(saved.ok).toBe(true);
    expect((await getSubmission(sarahSub))!.values).not.toHaveProperty("ghost");

    const stale = await saveWorksheetValues(
      sarahSub,
      sarah.personId,
      sarahDraft(values),
      rev0,
    );
    expect(stale).toEqual(failure("worksheet_stale"));

    // 3.4 — submitting needs the project and an Approving Officer.
    const rev = await revisionOf(sarahSub);
    expect(
      await submitWorksheet(
        asSarah(),
        sarahSub,
        sarah.personId,
        sarahDraft(
          { metric: "Uptime", value: 99 },
          { project: " ", approverPersonId: null },
        ),
        rev,
      ),
    ).toEqual(
      failure("submission_details_missing", {
        fieldErrors: {
          project: [errorMessage("project_required")],
          approverPersonId: [errorMessage("approver_required")],
        },
      }),
    );
    // The approver can't be the officer, and must have an active account (Bryan has none).
    const bryan = (await listGroupsWithMembers())
      .find((g) => g.id === groupId)!
      .members.find((m) => m.name === "Bryan Koh")!;
    for (const [approverPersonId, code] of [
      [sarah.personId, "approver_is_self"],
      [bryan.personId, "approver_inactive"],
    ] as const)
      expect(
        await saveWorksheetValues(
          sarahSub,
          sarah.personId,
          sarahDraft(values, { approverPersonId }),
          rev,
        ),
      ).toEqual(failure(code, { field: "approverPersonId" }));

    const bad = await submitWorksheet(
      asSarah(),
      sarahSub,
      sarah.personId,
      sarahDraft(values),
      rev,
    );
    expect(bad).toEqual(
      failure("worksheet_has_issues", {
        params: { count: 1 },
        fieldErrors: { "values.value": ["Q4 Value is required"] },
      }),
    );

    // A draft remark is the officer's own until submitted (3.3).
    await addRemark(sarahSub, sarah.userId, "Latency is an estimate");
    expect(
      await listRemarks(sarahSub, { userId: chen.userId, role: "approver" }),
    ).toHaveLength(0);

    const ok = await submitWorksheet(
      asSarah(),
      sarahSub,
      sarah.personId,
      sarahDraft({ metric: "Uptime", value: 99, trend: "Up" }),
      rev,
    );
    expect(ok).toEqual({ ok: true, status: "submitted" });
    expect(await getSubmission(sarahSub)).toMatchObject({
      project: "HR Portal 2",
      approverName: "Director Chen",
    });
    expect(
      await listRemarks(sarahSub, { userId: chen.userId, role: "approver" }),
    ).toHaveLength(1);
    expect(
      (await listApproverQueue(chen.personId, chen.userId)).map((i) => i.id),
    ).toEqual([sarahSub]);
  });

  it("locks the officer out while under review and lets the AO return with a remark (4.3)", async () => {
    const sub = await getSubmission(sarahSub);
    expect(
      (
        await saveWorksheetValues(
          sarahSub,
          sarah.personId,
          sarahDraft(sub!.values),
          sub!.revision,
        )
      ).ok,
    ).toBe(false);

    const actor = { id: chen.userId, label: "Director Chen" };
    expect(
      await decideSubmission(actor, sarahSub, chen.personId, "return", " "),
    ).toMatchObject({ ok: false });
    expect(
      await decideSubmission(
        { id: faisal.userId, label: "F" },
        sarahSub,
        faisal.personId,
        "approve",
        null,
      ),
    ).toMatchObject({
      ok: false,
    });
    expect(
      await decideSubmission(
        actor,
        sarahSub,
        chen.personId,
        "return",
        "Q4 value looks off",
      ),
    ).toEqual({
      ok: true,
      status: "returned",
    });
    const officerView = await listRemarks(sarahSub, {
      userId: sarah.userId,
      role: "officer",
    });
    expect(officerView.map((r) => [r.authorRole, r.body])).toEqual([
      ["officer", "Latency is an estimate"],
      ["approver", "Q4 value looks off"],
    ]);
    const inbox = await listOfficerInbox(sarah.personId, sarah.userId);
    expect(inbox.find((i) => i.id === sarahSub)).toMatchObject({
      status: "returned",
      unreadRemarks: 1,
    });
  });

  it("shows the officer the remark written with the decision, even when its timestamp has microseconds", async () => {
    // A remark made in the decision's own transaction shares the status change's exact
    // timestamp. Postgres keeps microseconds and a JS Date keeps milliseconds, so comparing the
    // two in the app would hide it.
    await db.execute(sql`
      update remarks set created_at = '2026-01-01 00:00:00.123456+00'
      where submission_id = ${sarahSub} and body = 'Q4 value looks off'`);
    await db.execute(sql`
      update submissions set status_changed_at = '2026-01-01 00:00:00.123456+00'
      where id = ${sarahSub}`);
    const officerView = await listRemarks(sarahSub, {
      userId: sarah.userId,
      role: "officer",
    });
    expect(officerView.map((r) => r.body)).toContain("Q4 value looks off");
  });

  it("resubmits to the same AO and lands the approved worksheet in the Master Worksheet (3.6 / 4.4 / 2.8)", async () => {
    const sub = await getSubmission(sarahSub);
    // 3.4 — once submitted, the approver is fixed: a returned worksheet goes back to them.
    expect(
      await submitWorksheet(
        asSarah(),
        sarahSub,
        sarah.personId,
        sarahDraft(sub!.values, { approverPersonId: faisal.personId }),
        sub!.revision,
      ),
    ).toEqual(failure("approver_fixed", { field: "approverPersonId" }));
    const res = await submitWorksheet(
      asSarah(),
      sarahSub,
      sarah.personId,
      sarahDraft(sub!.values),
      sub!.revision,
    );
    expect(res).toEqual({ ok: true, status: "resubmitted" });
    expect((await getSubmission(sarahSub))!.approverName).toBe("Director Chen");
    expect(
      await decideSubmission(
        { id: chen.userId, label: "Director Chen" },
        sarahSub,
        chen.personId,
        "approve",
        null,
      ),
    ).toEqual({
      ok: true,
      status: "approved",
    });
    const request = await getRequestByRef(ref);
    const master = await listMasterRows(request!.id);
    expect(
      master.map((m) => [m.officerName, m.project, m.values.metric]),
    ).toEqual([["Sarah Tan", "HR Portal 2", "Uptime"]]);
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

    // Faisal fills part of his worksheet but never names a project or an approver.
    const faisalSub = (await listTracking(request!.id)).find(
      (t) => t.officerName === "Deputy Director Faisal",
    )!;
    const fs = await getSubmission(faisalSub.id);
    const blankDetails = { project: null, approverPersonId: null };
    await saveWorksheetValues(
      faisalSub.id,
      faisal.personId,
      { values: { metric: "Partial", value: null }, ...blankDetails },
      fs!.revision,
    );

    // Move the deadline into the past, then sweep.
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await db
      .update(collationRequests)
      .set({ deadlineAt: yesterday, deadlineDate: sgtToday(yesterday) })
      .where(eq(collationRequests.id, request!.id));
    expect(
      (
        await saveWorksheetValues(
          faisalSub.id,
          faisal.personId,
          { values: {}, ...blankDetails },
          fs!.revision + 1,
        )
      ).ok,
    ).toBe(false); // locked by time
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
      groupId: group.id,
      memberIds: group.members.map((m) => m.id),
      template: { kind: "existing", templateId: template.id },
      prefill: null,
    });
    if (!launched.ok) throw new Error(launched.message);
    const request = (await getRequestByRef(launched.ref))!;
    const [worksheet] = await listTracking(request.id);
    await addRemark(worksheet.id, pmo.id, "A remark");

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
      'Deleted template "Template delete test" (v1), used by 1 request(s)',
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
