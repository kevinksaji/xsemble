import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  auditEvents,
  collationRequests,
  people,
  remarks,
  submissions,
  uploadedFiles,
  users,
} from "@/db/schema";
import type { Db } from "@/lib/db";
import { sgtToday } from "@/lib/domain/deadline";
import type { TemplateField } from "@/lib/domain/fields";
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
  if (!created.ok) throw new Error(created.reason);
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
    ).toEqual({ ok: false, reason: "This person already has an account" });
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
    if (!created.ok) throw new Error(created.reason);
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
  /** project → the group member (officer on that project) */
  const member = new Map<string, string>();

  const launchOn = (
    template: string,
    projects: string[],
    over: Partial<Parameters<typeof launchRequest>[1]> = {},
  ) =>
    launchRequest(pmo, {
      name: "Product Metrics Collection",
      description: null,
      deadlineDate: "2099-12-31",
      groupId,
      memberIds: projects.map((p) => member.get(p)!),
      template: { kind: "existing", templateId: template },
      prefill: null,
      ...over,
    });

  it("creates a group where each project has one officer and one approver (2.3)", async () => {
    const created = await createGroup(pmo, {
      name: "PMCs",
      description: null,
      members: [
        {
          project: "HR Portal 2",
          person: { personId: sarah.personId },
          approver: { approverPersonId: chen.personId },
        },
        {
          project: "NGVTSS",
          person: {
            name: "Bryan Koh",
            email: "bryan@example.gov.sg",
            department: "Ops",
          },
          // Faisal is already in the directory: the email finds him, so no second person is made.
          approver: {
            approverName: "Deputy Director Faisal",
            approverEmail: "faisal@example.gov.sg",
          },
        },
        {
          project: "Border Ops Radar",
          person: { personId: faisal.personId },
          approver: { approverPersonId: chen.personId },
        },
      ],
    });
    expect(created.ok).toBe(true);
    const [group] = await listGroupsWithMembers();
    groupId = group.id;
    for (const m of group.members) member.set(m.project, m.id);
    expect(
      group.members.map((m) => [m.name, m.project, m.approverName]),
    ).toEqual([
      ["Sarah Tan", "HR Portal 2", "Director Chen"],
      ["Bryan Koh", "NGVTSS", "Deputy Director Faisal"],
      ["Deputy Director Faisal", "Border Ops Radar", "Director Chen"],
    ]);
  });

  it("refuses a member who approves themselves, a missing approver, and a project twice in a group", async () => {
    const one = (project: string, officer: string, approver: string) => ({
      project,
      person: { personId: officer },
      approver: { approverPersonId: approver },
    });
    expect(
      await createGroup(pmo, {
        name: "Self",
        description: null,
        members: [one("P1", sarah.personId, sarah.personId)],
      }),
    ).toMatchObject({ ok: false });
    expect(
      await createGroup(pmo, {
        name: "No approver",
        description: null,
        members: [
          {
            project: "P1",
            person: { personId: sarah.personId },
            approver: { approverName: " ", approverEmail: " " },
          },
        ],
      }),
    ).toEqual({
      ok: false,
      reason: "Each member needs an approver with an email",
    });
    // The database is the backstop for a project listed twice, even for different officers.
    await expect(
      createGroup(pmo, {
        name: "Twice",
        description: null,
        members: [
          one("Shared", sarah.personId, chen.personId),
          one("shared", faisal.personId, chen.personId),
        ],
      }),
    ).rejects.toThrow();
    expect((await listGroupsWithMembers()).map((g) => g.name)).toEqual([
      "PMCs",
    ]);
  });

  it("launches to chosen members of the group with a frozen template copy (2.1)", async () => {
    const created = await createTemplate(pmo, {
      name: "Metrics",
      fields,
      basedOn: null,
    });
    templateId = created.id;
    // A subset of the group: Sarah and Bryan, not Faisal.
    const launched = await launchOn(templateId, ["HR Portal 2", "NGVTSS"]);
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

    const tracking = await listTracking(request!.id);
    expect(
      tracking.map((r) => [r.officerName, r.project, r.approverName, r.status]),
    ).toEqual([
      ["Bryan Koh", "NGVTSS", "Deputy Director Faisal", "draft"],
      ["Sarah Tan", "HR Portal 2", "Director Chen", "draft"],
    ]);
    sarahSub = tracking.find((r) => r.officerName === "Sarah Tan")!.id;
    expect((await getSubmission(sarahSub))!.values).toEqual({});
  });

  it("only launches to members of the chosen group, and a project is in a request once (2.1)", async () => {
    const other = await createGroup(pmo, {
      name: "Other",
      description: null,
      members: [
        {
          project: "Elsewhere",
          person: {
            name: "Outsider",
            email: "outsider@example.gov.sg",
            department: null,
          },
          approver: { approverPersonId: chen.personId },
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
    ).toEqual({
      ok: false,
      reason: "Some selected recipients aren't in this group",
    });
    expect(await launchOn(templateId, [])).toEqual({
      ok: false,
      reason: "Select at least one recipient",
    });
    expect(
      await launchOn(templateId, ["NGVTSS"], { groupId: crypto.randomUUID() }),
    ).toEqual({ ok: false, reason: "The group no longer exists" });

    // The database refuses a second worksheet for a project in the same request.
    const request = await getRequestByRef(ref);
    const [first] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.requestId, request!.id));
    await expect(
      db.insert(submissions).values({
        requestId: request!.id,
        officerPersonId: faisal.personId,
        project: first.project.toUpperCase(),
        approverPersonId: chen.personId,
      }),
    ).rejects.toThrow();
  });

  it("pre-fills from Excel rows only when the recipients are on exactly its projects (2.7)", async () => {
    const { id: budget } = await createTemplate(pmo, {
      name: "Budget",
      fields,
      basedOn: null,
    });
    const excel = (projects: string[]) => ({
      prefill: {
        kind: "excel" as const,
        fileName: "budget.xlsx",
        rows: projects.map((project) => ({
          project,
          values: { metric: `${project} metric`, value: 1, trend: "Up" },
        })),
      },
    });

    // Exact: Sarah's and Bryan's projects are the file's projects.
    const ok = await launchOn(budget, ["HR Portal 2", "NGVTSS"], {
      ...excel(["hr portal 2", "NGVTSS"]),
    });
    expect(ok.ok).toBe(true);
    const request = await getRequestByRef(ok.ok ? ok.ref : "");
    const subs = await listTracking(request!.id);
    const values = Object.fromEntries(
      await Promise.all(
        subs.map(async (t) => [t.project, (await getSubmission(t.id))!.values]),
      ),
    );
    expect(values).toEqual({
      "HR Portal 2": { metric: "hr portal 2 metric", value: 1, trend: "Up" },
      NGVTSS: { metric: "NGVTSS metric", value: 1, trend: "Up" },
    });

    // The file has a project nobody is on.
    const missing = await launchOn(budget, ["HR Portal 2", "NGVTSS"], {
      ...excel(["HR Portal 2", "NGVTSS", "Nowhere"]),
    });
    expect(missing).toMatchObject({ ok: false });
    expect(!missing.ok && missing.reason).toContain("No recipient on: Nowhere");

    // A recipient is on a project the file doesn't have.
    const surplus = await launchOn(budget, ["HR Portal 2", "NGVTSS"], {
      ...excel(["HR Portal 2"]),
    });
    expect(!surplus.ok && surplus.reason).toContain(
      "Not in budget.xlsx: NGVTSS",
    );

    // Rows the template can't hold refuse the whole file.
    const bad = await launchOn(budget, ["HR Portal 2"], {
      prefill: {
        kind: "excel",
        fileName: "budget.xlsx",
        rows: [{ project: "HR Portal 2", values: { value: "abc" } }],
      },
    });
    expect(!bad.ok && bad.reason).toContain("budget.xlsx: HR Portal 2:");
  });

  it("saves a new template with the request, and leaves nothing behind when the launch is refused (2.1)", async () => {
    const before = (await listTemplates()).length;
    const refused = await launchOn(templateId, ["HR Portal 2", "NGVTSS"], {
      template: { kind: "new", name: "Fresh", fields },
      prefill: {
        kind: "excel",
        fileName: "fresh.xlsx",
        rows: [{ project: "Nowhere", values: {} }],
      },
    });
    expect(refused.ok).toBe(false);
    expect(await listTemplates()).toHaveLength(before);

    const launched = await launchOn(templateId, ["HR Portal 2"], {
      name: "Fresh request",
      template: {
        kind: "new",
        name: "Fresh",
        fields,
        basedOnTemplateId: templateId,
      },
    });
    expect(launched.ok).toBe(true);
    const fresh = (await listTemplates()).find((t) => t.name === "Fresh");
    expect(fresh).toMatchObject({ usedBy: 1, basedOnTemplateName: "Metrics" });

    // A name already in use is refused, and the launch with it.
    const dup = await launchOn(templateId, ["HR Portal 2"], {
      name: "Another",
      template: { kind: "new", name: "FRESH", fields },
    });
    expect(dup).toEqual({
      ok: false,
      reason: "A template with this name already exists",
    });
  });

  it("autosaves with a revision guard and validates on submit (3.2 / 3.4)", async () => {
    const sub = await getSubmission(sarahSub);
    // A required value left blank, plus a field the template doesn't have (dropped on save).
    const values = { metric: "Uptime", value: null, trend: "Up", ghost: "x" };
    const saved = await saveWorksheetValues(
      sarahSub,
      sarah.personId,
      values,
      sub!.revision,
    );
    expect(saved.ok).toBe(true);
    expect((await getSubmission(sarahSub))!.values).not.toHaveProperty("ghost");

    const stale = await saveWorksheetValues(
      sarahSub,
      sarah.personId,
      values,
      sub!.revision,
    );
    expect(stale).toMatchObject({ ok: false, code: "stale" });

    const rev = saved.ok ? saved.revision : 0;
    const bad = await submitWorksheet(
      { id: sarah.userId, label: "Sarah Tan" },
      sarahSub,
      sarah.personId,
      values,
      rev,
    );
    expect(bad).toMatchObject({
      ok: false,
      code: "invalid",
      issues: [{ fieldId: "value", message: "Q4 Value is required" }],
    });

    // A draft remark is the officer's own until submitted (3.3).
    await addRemark(sarahSub, sarah.userId, "Latency is an estimate");
    expect(
      await listRemarks(sarahSub, { userId: chen.userId, role: "approver" }),
    ).toHaveLength(0);

    const ok = await submitWorksheet(
      { id: sarah.userId, label: "Sarah Tan" },
      sarahSub,
      sarah.personId,
      { metric: "Uptime", value: 99, trend: "Up" },
      rev,
    );
    expect(ok).toEqual({ ok: true, status: "submitted" });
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
          sub!.values,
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
    const res = await submitWorksheet(
      { id: sarah.userId, label: "Sarah Tan" },
      sarahSub,
      sarah.personId,
      sub!.values,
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
      master.map((m) => [m.project, m.officerName, m.values.metric]),
    ).toEqual([["HR Portal 2", "Sarah Tan", "Uptime"]]);
  });

  it("pre-fills from an earlier request on the same template, on exactly its projects (2.10)", async () => {
    const earlier = await listCopySources(templateId);
    expect(earlier).toEqual([
      expect.objectContaining({
        ref,
        groupId,
        approved: 1,
        projects: ["HR Portal 2", "NGVTSS"],
      }),
    ]);
    const source = await getRequestByRef(ref);

    // Exact: the same two projects. Sarah's approved worksheet carries over by field id (the
    // template has since dropped two fields); Bryan's was never approved, so his starts blank.
    const launched = await launchOn(templateId, ["HR Portal 2", "NGVTSS"], {
      name: "Q+1",
      prefill: { kind: "request", requestId: source!.id },
    });
    expect(launched.ok).toBe(true);
    const next = await getRequestByRef(launched.ok ? launched.ref : "");
    const tracking = await listTracking(next!.id);
    const byProject = Object.fromEntries(
      await Promise.all(
        tracking.map(async (t) => [
          t.project,
          (await getSubmission(t.id))!.values,
        ]),
      ),
    );
    expect(byProject).toEqual({
      "HR Portal 2": { metric: "Uptime" },
      NGVTSS: {},
    });

    // Not exact: a recipient missing, or one more than the earlier request had.
    const fewer = await launchOn(templateId, ["HR Portal 2"], {
      prefill: { kind: "request", requestId: source!.id },
    });
    expect(!fewer.ok && fewer.reason).toContain("No recipient on: NGVTSS");
    const more = await launchOn(
      templateId,
      ["HR Portal 2", "NGVTSS", "Border Ops Radar"],
      { prefill: { kind: "request", requestId: source!.id } },
    );
    expect(!more.ok && more.reason).toContain(
      "Not in Product Metrics Collection: Border Ops Radar",
    );

    // Only a request on this template can be a source.
    const unrelated = await createTemplate(pmo, {
      name: "Unrelated",
      fields,
      basedOn: null,
    });
    const wrong = await launchOn(unrelated.id, ["HR Portal 2", "NGVTSS"], {
      prefill: { kind: "request", requestId: source!.id },
    });
    expect(wrong).toEqual({
      ok: false,
      reason: "That request isn't available as a pre-fill for this template",
    });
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
    const launched = await launchOn(templateId, ["HR Portal 2", "NGVTSS"], {
      name: "Copy of Q",
      template: {
        kind: "new",
        name: "Metrics copy",
        fields: copied,
        basedOnTemplateId: templateId,
      },
      prefill: { kind: "request", requestId: src.id },
    });
    expect(launched.ok).toBe(true);
    const request = await getRequestByRef(launched.ok ? launched.ref : "");
    const sarahRow = (await listTracking(request!.id)).find(
      (t) => t.project === "HR Portal 2",
    );
    const values = (await getSubmission(sarahRow!.id))!.values;
    expect(values).toMatchObject({ c_metric: expect.anything() });
    expect(values).not.toHaveProperty("c_trend");

    // A template that copies nothing has no earlier requests to pre-fill from.
    const orphan = await launchOn(templateId, ["HR Portal 2", "NGVTSS"], {
      name: "Orphan",
      template: { kind: "new", name: "No history", fields },
      prefill: { kind: "request", requestId: src.id },
    });
    expect(orphan).toEqual({
      ok: false,
      reason: "That request isn't available as a pre-fill for this template",
    });
  });

  it("adds members of the request's own group before the deadline and auto-approves at the deadline (2.1 / 5.1)", async () => {
    const request = await getRequestByRef(ref);
    // Faisal is on Border Ops Radar in the group; Sarah's project is already in the request.
    expect(
      await addOfficers(pmo, request!.id, [member.get("Border Ops Radar")!]),
    ).toEqual({ ok: true, added: 1 });
    expect(
      await addOfficers(pmo, request!.id, [member.get("HR Portal 2")!]),
    ).toEqual({ ok: false, reason: "Already in this request: HR Portal 2" });
    const otherGroup = (await listGroupsWithMembers()).find(
      (g) => g.name === "Other",
    )!;
    expect(
      await addOfficers(pmo, request!.id, [otherGroup.members[0].id]),
    ).toEqual({
      ok: false,
      reason: "Some selected recipients aren't in this group",
    });

    const faisalSub = (await listTracking(request!.id)).find(
      (t) => t.project === "Border Ops Radar",
    )!;
    const fs = await getSubmission(faisalSub.id);
    await saveWorksheetValues(
      faisalSub.id,
      faisal.personId,
      { metric: "Partial", value: null },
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
          {},
          fs!.revision + 1,
        )
      ).ok,
    ).toBe(false); // locked by time
    expect(
      await addOfficers(pmo, request!.id, [member.get("Border Ops Radar")!]),
    ).toEqual({
      ok: false,
      reason: "Officers can only be added before the deadline",
    });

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
      (await listTracking(request!.id)).map((t) => [t.project, t.status]),
    );
    expect(statuses).toEqual({
      "HR Portal 2": "approved",
      NGVTSS: "not_submitted",
      "Border Ops Radar": "auto_approved",
    });
    const master = await listMasterRows(request!.id);
    expect(
      master.find((m) => m.project === "Border Ops Radar")?.values,
    ).toEqual({ metric: "Partial", value: null });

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
  const sarahOn = (project: string, approver = chen.personId) => ({
    project,
    person: { personId: sarah.personId },
    approver: { approverPersonId: approver },
  });
  const byName = async (name: string) =>
    (await listGroupsWithMembers()).find((g) => g.name === name)!;

  it("renames a group and replaces its members, letting two projects swap officers", async () => {
    const created = await createGroup(pmo, {
      name: "Swap",
      description: null,
      members: [
        sarahOn("Alpha"),
        {
          project: "Beta",
          person: { personId: faisal.personId },
          approver: { approverPersonId: chen.personId },
        },
      ],
    });
    if (!created.ok) throw new Error(created.reason);

    const updated = await updateGroup(pmo, created.id, {
      name: "Swapped",
      description: "Now swapped",
      members: [
        {
          project: "Alpha",
          person: { personId: faisal.personId },
          approver: { approverPersonId: chen.personId },
        },
        sarahOn("Beta"),
        sarahOn("Gamma", faisal.personId),
      ],
    });
    expect(updated).toEqual({ ok: true, id: created.id });

    const group = (await getGroupWithMembers(created.id))!;
    expect(group).toMatchObject({
      name: "Swapped",
      description: "Now swapped",
    });
    expect(
      group.members.map((m) => [m.project, m.name, m.approverName]),
    ).toEqual([
      ["Alpha", "Deputy Director Faisal", "Director Chen"],
      ["Beta", "Sarah Tan", "Director Chen"],
      ["Gamma", "Sarah Tan", "Deputy Director Faisal"],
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
      members: [sarahOn("Alpha", sarah.personId)],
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
        members: [sarahOn("Alpha")],
      }),
    ).toEqual({ ok: false, reason: "Group not found" });
  });

  it("lets a group keep its own name but not take another group's", async () => {
    const group = await byName("Swapped");
    expect(await groupNameTaken("swapped", group.id)).toBe(false);
    expect(await groupNameTaken("swapped")).toBe(true);
    expect(await groupNameTaken("Swapped", crypto.randomUUID())).toBe(true);
  });

  it("deletes a request with its worksheets, remarks and file records, and returns the files to remove (2.12)", async () => {
    const group = await byName("Swapped");
    const template = await createTemplate(pmo, {
      name: "Request delete test",
      fields,
      basedOn: null,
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
    if (!launched.ok) throw new Error(launched.reason);
    const request = (await getRequestByRef(launched.ref))!;
    const [worksheet] = await listTracking(request.id);
    await addRemark(worksheet.id, pmo.id, "A remark");
    await db.insert(uploadedFiles).values({
      submissionId: worksheet.id,
      originalName: "evidence.pdf",
      storageKey: "2099/12/evidence.pdf",
      contentType: "application/pdf",
      sizeBytes: 10,
    });

    const deleted = await deleteRequest(pmo, launched.ref);
    expect(deleted).toEqual({
      ok: true,
      name: "To be deleted",
      storageKeys: ["2099/12/evidence.pdf"],
    });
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
    expect(
      await db
        .select()
        .from(uploadedFiles)
        .where(eq(uploadedFiles.submissionId, worksheet.id)),
    ).toHaveLength(0);
    expect(await getTemplate(template.id)).not.toBeNull();
    const [audit] = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.action, "request.delete"));
    expect(audit.summary).toBe(
      `Deleted "To be deleted" (${launched.ref}) with ${group.members.length} worksheet(s), 0 approved`,
    );
    expect(await deleteRequest(pmo, launched.ref)).toEqual({
      ok: false,
      reason: "Request not found",
    });
  });

  it("deletes a group but keeps the worksheets of a request launched from it", async () => {
    const group = await byName("Swapped");
    const template = await createTemplate(pmo, {
      name: "Delete test",
      fields,
      basedOn: null,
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
    if (!launched.ok) throw new Error(launched.reason);

    expect(await deleteGroup(pmo, group.id)).toEqual({ ok: true });
    expect(await getGroupWithMembers(group.id)).toBeNull();

    const request = (await getRequestByRef(launched.ref))!;
    expect(request.groupId).toBeNull();
    expect(await listTracking(request.id)).toHaveLength(3);
    expect(await deleteGroup(pmo, group.id)).toEqual({
      ok: false,
      reason: "Group not found",
    });
    const [audit] = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.action, "group.delete"));
    expect(audit.summary).toBe('Deleted group "Swapped"');
  });
});
