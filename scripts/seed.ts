/**
 * Local demo data — people, accounts, three overlapping groups, two templates, a launched request and a
 * closed, already-approved previous request (to try "Pre-fill from" on the launch page).
 * Human-only and local-only: refuses to run against a non-local database.
 *
 *   SEED_PASSWORD="a-long-local-password" npm run seed   # demo accounts get this password
 *   npm run seed                                         # prints one-time setup links instead
 */
import "dotenv/config";

import { eq, sql } from "drizzle-orm";

import { people, submissions, users } from "@/db/schema";
import { env } from "@/env";
import { hashPassword } from "@/lib/auth/password";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { closeDb, getDb } from "@/lib/db";
import { dateFromDaysFromToday } from "@/lib/domain/deadline";
import { newFieldId, type TemplateField } from "@/lib/domain/fields";
import { createAccount } from "@/repositories/accounts";
import { decideSubmission } from "@/repositories/approvals";
import type { Actor } from "@/repositories/audit";
import { issueSetupToken } from "@/repositories/auth";
import {
  createGroup,
  groupNameTaken,
  type GroupWithMembers,
  listGroupsWithMembers,
} from "@/repositories/groups";
import { launchRequest } from "@/repositories/launch";
import {
  getRequestByRef,
  listRequests,
  listTracking,
} from "@/repositories/requests";
import { createTemplate, listTemplates } from "@/repositories/templates";
import { submitWorksheet } from "@/repositories/worksheets";

const DEMO = [
  { handle: "pat.pmo", name: "Pat Lim", department: "PMO", isPmo: true },
  {
    handle: "sarah.tan",
    name: "Sarah Tan",
    department: "HR Systems",
    isPmo: false,
  },
  {
    handle: "aisha.rahman",
    name: "Aisha Rahman",
    department: "HR Systems",
    isPmo: false,
  },
  {
    handle: "rahim.osman",
    name: "Rahim Osman",
    department: "HR Systems",
    isPmo: false,
  },
  {
    handle: "bryan.koh",
    name: "Bryan Koh",
    department: "Vessel Traffic",
    isPmo: false,
  },
  {
    handle: "nicole.chua",
    name: "Nicole Chua",
    department: "Border Ops",
    isPmo: false,
  },
  {
    handle: "director.chen",
    name: "Director Chen",
    department: "Central",
    isPmo: false,
  },
  {
    handle: "dd.faisal",
    name: "Deputy Director Faisal",
    department: "Border Ops",
    isPmo: false,
  },
];

function assertLocal() {
  const host = new URL(env.DATABASE_URL).hostname;
  if (!["localhost", "127.0.0.1", "db", "postgres"].includes(host)) {
    throw new Error(`Refusing to seed non-local database host "${host}".`);
  }
}

const CURRENT_REQUEST = "Product Metrics Collection";
const PREVIOUS_REQUEST = "Product Metrics Q3";

/**
 * The current request's progress, so the whole flow can be tried by hand: every worksheet is
 * already submitted and approved except "HR Portal 2", which Sarah still has to fill in and submit
 * (then Director Chen approves it). Each of these goes through the real submit and approve steps.
 */
const CURRENT_PROGRESS: {
  project: string;
  officer: string;
  approver: string;
  values: { uptime: number; tickets: number; trend: string };
}[] = [
  {
    project: "HR Portal 3",
    officer: "aisha.rahman",
    approver: "director.chen",
    values: { uptime: 97.4, tickets: 4, trend: "Up" },
  },
  {
    project: "Payroll Modernisation",
    officer: "rahim.osman",
    approver: "director.chen",
    values: { uptime: 99.1, tickets: 6, trend: "Up" },
  },
  {
    project: "NGVTSS / VTSS 2.0",
    officer: "bryan.koh",
    approver: "director.chen",
    values: { uptime: 96.8, tickets: 33, trend: "Down" },
  },
  {
    project: "Border Ops Radar",
    officer: "nicole.chua",
    approver: "dd.faisal",
    values: { uptime: 95.4, tickets: 18, trend: "Flat" },
  },
  {
    project: "Case Management System",
    officer: "sarah.tan",
    approver: "director.chen",
    values: { uptime: 98.2, tickets: 9, trend: "Flat" },
  },
];

/** Each worksheet of the previous request: how it ended, and its one row of values (2.1). */
const PREVIOUS_OUTCOMES: Record<
  string,
  | {
      status: "approved" | "auto_approved";
      values: { uptime: number; tickets: number; trend: string };
    }
  | { status: "not_submitted"; values?: undefined }
> = {
  "HR Portal 2": {
    status: "approved",
    values: { uptime: 99.9, tickets: 12, trend: "Up" },
  },
  "HR Portal 3": {
    status: "approved",
    values: { uptime: 99.2, tickets: 3, trend: "Up" },
  },
  "Payroll Modernisation": {
    status: "approved",
    values: { uptime: 98.5, tickets: 7, trend: "Flat" },
  },
  "NGVTSS / VTSS 2.0": {
    status: "approved",
    values: { uptime: 97.2, tickets: 40, trend: "Down" },
  },
  "Border Ops Radar": {
    status: "auto_approved",
    values: { uptime: 95, tickets: 21, trend: "Flat" },
  },
  "Case Management System": { status: "not_submitted" },
};

/** The ids of the named fields, or null if the template doesn't have all of them. */
function fieldIdsByName<N extends string>(
  fields: TemplateField[],
  names: readonly N[],
): Record<N, string> | null {
  const ids = names.map((n) => fields.find((f) => f.name === n)?.id);
  return ids.every(Boolean)
    ? (Object.fromEntries(names.map((n, i) => [n, ids[i]])) as Record<
        N,
        string
      >)
    : null;
}

/**
 * 2.10 — a closed previous request whose worksheets are already decided, so "Pre-fill from" has
 * a source to copy. Written with its final statuses directly, since the normal flow refuses
 * submissions after a deadline.
 */
async function seedPreviousRequest(actor: Actor, group: GroupWithMembers) {
  if ((await listRequests()).some((r) => r.name === PREVIOUS_REQUEST)) return;
  const template = (await listTemplates()).find((t) => t.name === "Metrics");
  const ids =
    template &&
    fieldIdsByName(template.fields, ["Uptime %", "Open tickets", "Trend"]);
  if (!template || !ids) {
    console.info(
      `Skipped "${PREVIOUS_REQUEST}": the Metrics template has older columns. Run \`npm run db:reset\` to rebuild the demo data.`,
    );
    return;
  }
  const launched = await launchRequest(actor, {
    name: PREVIOUS_REQUEST,
    description: "Last quarter's product metrics (already approved).",
    deadlineDate: dateFromDaysFromToday(-14),
    groupId: group.id,
    memberIds: group.members.map((m) => m.id),
    template: { kind: "existing", templateId: template.id },
    prefill: null,
  });
  if (!launched.ok) return;
  const request = (await getRequestByRef(launched.ref))!;
  const now = new Date();
  for (const worksheet of await listTracking(request.id)) {
    const outcome = PREVIOUS_OUTCOMES[worksheet.project];
    if (!outcome) continue;
    const decided = outcome.status !== "not_submitted";
    await getDb()
      .update(submissions)
      .set({
        status: outcome.status,
        values: outcome.values
          ? {
              [ids["Uptime %"]]: outcome.values.uptime,
              [ids["Open tickets"]]: outcome.values.tickets,
              [ids["Trend"]]: outcome.values.trend,
            }
          : {},
        statusChangedAt: now,
        firstSubmittedAt: decided ? now : null,
        lastSubmittedAt: decided ? now : null,
        decidedAt: decided ? now : null,
      })
      .where(eq(submissions.id, worksheet.id));
  }
}

/** Submits and approves the worksheets in `CURRENT_PROGRESS`, leaving the others as drafts. */
async function progressCurrentRequest(
  ref: string,
  ids: Map<string, { userId: string; personId: string }>,
) {
  const request = (await getRequestByRef(ref))!;
  const field = fieldIdsByName(request.fields, [
    "Uptime %",
    "Open tickets",
    "Trend",
  ]);
  if (!field) return;
  const actorOf = (handle: string): NonNullable<Actor> => ({
    id: ids.get(handle)!.userId,
    label: DEMO.find((d) => d.handle === handle)!.name,
  });
  const worksheets = await listTracking(request.id);
  for (const step of CURRENT_PROGRESS) {
    const worksheet = worksheets.find((w) => w.project === step.project);
    if (!worksheet) continue;
    const values = {
      [field["Uptime %"]]: step.values.uptime,
      [field["Open tickets"]]: step.values.tickets,
      [field["Trend"]]: step.values.trend,
    };
    const submitted = await submitWorksheet(
      actorOf(step.officer),
      worksheet.id,
      ids.get(step.officer)!.personId,
      values,
      0,
    );
    if (!submitted.ok)
      throw new Error(`Seeding ${step.project}: ${submitted.reason}`);
    const decided = await decideSubmission(
      actorOf(step.approver),
      worksheet.id,
      ids.get(step.approver)!.personId,
      "approve",
      null,
    );
    if (!decided.ok)
      throw new Error(`Seeding ${step.project}: ${decided.reason}`);
  }
}

async function main() {
  assertLocal();
  const actor = null;
  const password = process.env.SEED_PASSWORD;
  if (password && password.length < 12)
    throw new Error("SEED_PASSWORD must be at least 12 characters");
  const passwordHash = password ? await hashPassword(password) : null;
  const ids = new Map<string, { userId: string; personId: string }>();

  for (const d of DEMO) {
    const email = `${d.handle}@example.gov.sg`;
    const [known] = await getDb()
      .select({ userId: users.id, personId: users.personId })
      .from(people)
      .innerJoin(users, eq(users.personId, people.id))
      .where(eq(sql`lower(${people.email})`, email));
    if (known) {
      ids.set(d.handle, known);
      continue;
    }
    const created = await createAccount(actor, {
      person: { name: d.name, email, department: d.department },
      isPmo: d.isPmo,
    });
    if (!created.ok) throw new Error(`Seeding ${email}: ${created.reason}`);
    const { userId } = created;
    const [u] = await getDb()
      .select({ personId: users.personId })
      .from(users)
      .where(eq(users.id, userId));
    ids.set(d.handle, { userId, personId: u.personId });
    if (passwordHash) {
      await getDb()
        .update(users)
        .set({ passwordHash, status: "active" })
        .where(eq(users.id, userId));
    } else {
      const token = generateToken();
      await issueSetupToken({
        userId,
        tokenHash: hashToken(token),
        purpose: "setup",
        createdById: null,
      });
      console.info(`${email.padEnd(32)} ${env.APP_URL}/setup/${token}`);
    }
  }
  const p = (u: string) => ids.get(u)!.personId;

  // 2.1 — a request goes to one group, and in a group each project has one officer and
  // one approver. "Project Reporting" holds every demo project, so a request to all of it can
  // pre-fill from the previous one; "Border and Vessel" is a different set of projects, to see
  // the "create a group first" warning when the recipients don't match.
  const groups: {
    name: string;
    description: string;
    members: [handle: string, project: string, approver: string][];
  }[] = [
    {
      name: "Project Reporting",
      description: "Every project reported to the PMG dashboard",
      members: [
        ["sarah.tan", "HR Portal 2", "director.chen"],
        ["aisha.rahman", "HR Portal 3", "director.chen"],
        ["rahim.osman", "Payroll Modernisation", "director.chen"],
        ["bryan.koh", "NGVTSS / VTSS 2.0", "director.chen"],
        ["nicole.chua", "Border Ops Radar", "dd.faisal"],
        ["sarah.tan", "Case Management System", "director.chen"],
      ],
    },
    {
      name: "Border and Vessel",
      description: "Border and vessel traffic projects",
      members: [
        ["bryan.koh", "NGVTSS / VTSS 2.0", "director.chen"],
        ["nicole.chua", "Border Ops Radar", "dd.faisal"],
      ],
    },
  ];
  for (const g of groups) {
    if (await groupNameTaken(g.name)) continue;
    const created = await createGroup(actor, {
      name: g.name,
      description: g.description,
      members: g.members.map(([handle, project, approver]) => ({
        project,
        person: { personId: p(handle) },
        approver: { approverPersonId: p(approver) },
      })),
    });
    if (!created.ok)
      throw new Error(`Seeding group "${g.name}": ${created.reason}`);
  }
  const reporting = (await listGroupsWithMembers()).find(
    (g) => g.name === "Project Reporting",
  );
  if (!reporting) throw new Error('The "Project Reporting" group is missing');

  const existing = new Set((await listTemplates()).map((t) => t.name));
  const metrics: TemplateField[] = [
    {
      id: newFieldId(),
      name: "Uptime %",
      type: "number",
      required: true,
      options: [],
    },
    {
      id: newFieldId(),
      name: "Open tickets",
      type: "number",
      required: true,
      options: [],
    },
    {
      id: newFieldId(),
      name: "Trend",
      type: "dropdown",
      required: true,
      options: ["Up", "Flat", "Down"],
    },
  ];
  const templateIds = new Map(
    (await listTemplates()).map((t) => [t.name, t.id]),
  );
  if (!templateIds.has("Metrics")) {
    const { id } = await createTemplate(actor, {
      name: "Metrics",
      fields: metrics,
      basedOn: null,
    });
    templateIds.set("Metrics", id);
  }
  // Keyed on the request (not the template) so a partially failed run can be resumed.
  if (!(await listRequests()).some((r) => r.name === CURRENT_REQUEST)) {
    const launched = await launchRequest(actor, {
      name: CURRENT_REQUEST,
      description: "Quarterly product metrics for the PMG dashboard.",
      deadlineDate: dateFromDaysFromToday(5),
      groupId: reporting.id,
      memberIds: reporting.members.map((m) => m.id),
      template: { kind: "existing", templateId: templateIds.get("Metrics")! },
      prefill: null,
    });
    if (launched.ok) await progressCurrentRequest(launched.ref, ids);
  }
  await seedPreviousRequest(actor, reporting);
  if (!existing.has("RF Projects")) {
    await createTemplate(actor, {
      name: "RF Projects",
      fields: [
        {
          id: newFieldId(),
          name: "Project Title",
          type: "text",
          required: true,
          options: [],
        },
        {
          id: newFieldId(),
          name: "PMC",
          type: "text",
          required: true,
          options: [],
        },
        {
          id: newFieldId(),
          name: "TCO (or revised TCO for SAOR)",
          type: "number",
          required: true,
          options: [],
        },
        {
          id: newFieldId(),
          name: "Final AOR Approval Forum",
          type: "dropdown",
          required: true,
          options: ["DARFC", "MARFC", "EXCO"],
        },
        {
          id: newFieldId(),
          name: "Planned HTX RF Date",
          type: "date",
          required: false,
          options: [],
        },
        {
          id: newFieldId(),
          name: "AOR Paper Status",
          type: "dropdown",
          required: true,
          options: ["Still drafting", "Submitted", "Approved"],
        },
        {
          id: newFieldId(),
          name: "Supporting paper",
          type: "file",
          required: false,
          options: [],
        },
      ],
      basedOn: null,
    });
  }
  console.info(
    password
      ? "Seeded. Demo accounts use SEED_PASSWORD."
      : "Seeded. Open the links above to set demo passwords.",
  );
  console.info(
    `Try the whole flow: in "${CURRENT_REQUEST}", sign in as sarah.tan@example.gov.sg and fill in and submit "HR Portal 2", then sign in as director.chen@example.gov.sg and approve it under Reviews. The other worksheets are already approved.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
