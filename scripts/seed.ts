/**
 * Local demo data (see docs/DEMO.md) — people, accounts, one "Project Reporting" group, a "Metrics"
 * template and a closed, fully approved previous request (to try "Pre-fill from" on the launch
 * page), an open "Readiness Check" request waiting on Sarah Tan (to try an officer's first
 * submission), and a "Risk Review" request with worksheets at each stage of the Head → DD →
 * Director approval chain (to try the review queue and approval progress).
 * Human-only and local-only: refuses to run against a non-local database.
 *
 *   SEED_PASSWORD="a-long-local-password" npm run seed   # demo accounts get this password
 *   npm run seed                                         # prints one-time setup links instead
 */
import "dotenv/config";

import { eq, sql } from "drizzle-orm";

import {
  collationRequests,
  people,
  submissionApprovers,
  submissions,
  users,
} from "@/db/schema";
import { env } from "@/env";
import { hashPassword } from "@/lib/auth/password";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { closeDb, getDb } from "@/lib/db";
import { DEFAULT_APPROVAL_LEVELS } from "@/lib/domain/approval-levels";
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
import {
  saveSubmissionDetails,
  saveWorksheetValues,
  submitWorksheet,
} from "@/repositories/worksheets";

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
    handle: "head.lim",
    name: "Head Lim",
    department: "HR Systems",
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

const PREVIOUS_REQUEST = "Product Metrics Q3";

/**
 * The approvers every demo officer picks, by level: Head, DD, Director (3.4).
 */
const DEMO_CHAIN = ["head.lim", "dd.faisal", "director.chen"];

/**
 * Each officer's worksheet in the previous request (by handle): the project they chose for it
 * (3.4), how it ended (with how many levels had approved), and its one row of values.
 */
const PREVIOUS_OUTCOMES: Record<
  string,
  {
    project: string;
    status: "approved" | "auto_approved";
    levelsApproved: number;
    values: { uptime: number; tickets: number; trend: string };
  }
> = {
  "sarah.tan": {
    project: "HR Portal 2",
    status: "approved",
    levelsApproved: 3,
    values: { uptime: 99.9, tickets: 12, trend: "Up" },
  },
  "aisha.rahman": {
    project: "HR Portal 3",
    status: "approved",
    levelsApproved: 3,
    values: { uptime: 99.2, tickets: 3, trend: "Up" },
  },
  "rahim.osman": {
    project: "Payroll Modernisation",
    status: "approved",
    levelsApproved: 3,
    values: { uptime: 98.5, tickets: 7, trend: "Flat" },
  },
  "bryan.koh": {
    project: "NGVTSS / VTSS 2.0",
    status: "approved",
    levelsApproved: 3,
    values: { uptime: 97.2, tickets: 40, trend: "Down" },
  },
  "nicole.chua": {
    project: "Border Ops Radar",
    status: "auto_approved",
    levelsApproved: 1,
    values: { uptime: 95, tickets: 21, trend: "Flat" },
  },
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
async function seedPreviousRequest(
  actor: Actor,
  group: GroupWithMembers,
  personIdOf: (handle: string) => string,
) {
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
    description:
      "Q3 product metrics for the PMG dashboard: uptime, open tickets and trend per project.",
    deadlineDate: dateFromDaysFromToday(-14),
    approvalLevels: [...DEFAULT_APPROVAL_LEVELS],
    groupId: group.id,
    memberIds: group.members.map((m) => m.id),
    template: { kind: "existing", templateId: template.id },
    prefill: null,
  });
  if (!launched.ok) return;
  const request = (await getRequestByRef(launched.ref))!;
  const now = new Date();
  // It ran last quarter: list it that way (the launch dates it today).
  await getDb()
    .update(collationRequests)
    .set({ createdAt: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000) })
    .where(eq(collationRequests.id, request.id));
  const worksheets = await listTracking(request.id);
  for (const [handle, outcome] of Object.entries(PREVIOUS_OUTCOMES)) {
    const worksheet = worksheets.find(
      (w) => w.officerPersonId === personIdOf(handle),
    );
    if (!worksheet) continue;
    await getDb()
      .update(submissions)
      .set({
        project: outcome.project,
        status: outcome.status,
        currentLevel: null,
        reviewRound: 1,
        values: {
          [ids["Uptime %"]]: outcome.values.uptime,
          [ids["Open tickets"]]: outcome.values.tickets,
          [ids["Trend"]]: outcome.values.trend,
        },
        turnStartedAt: now,
        firstSubmittedAt: now,
        lastSubmittedAt: now,
        decidedAt: now,
      })
      .where(eq(submissions.id, worksheet.id));
    await getDb()
      .insert(submissionApprovers)
      .values(
        DEMO_CHAIN.map((approver, level) => ({
          submissionId: worksheet.id,
          level,
          personId: personIdOf(approver),
          approvedAt: level < outcome.levelsApproved ? now : null,
        })),
      );
  }
}

const OPEN_REQUEST = "Q4 Readiness Check";

/**
 * 3.4 — an open request sent to Sarah only, so her worksheet waits as a Draft with no project and
 * no approvers: she sets them on the worksheet before submitting.
 */
async function seedOpenRequest(
  actor: Actor,
  group: GroupWithMembers,
  personIdOf: (handle: string) => string,
) {
  if ((await listRequests()).some((r) => r.name === OPEN_REQUEST)) return;
  const member = group.members.find(
    (m) => m.personId === personIdOf("sarah.tan"),
  );
  if (!member)
    throw new Error("Sarah Tan is not in the Project Reporting group");
  const fields: TemplateField[] = [
    {
      id: newFieldId(),
      name: "Go-live date",
      type: "date",
      required: true,
      options: [],
    },
    {
      id: newFieldId(),
      name: "Status",
      type: "dropdown",
      required: true,
      options: ["On track", "At risk", "Delayed"],
    },
    {
      id: newFieldId(),
      name: "Notes",
      type: "text",
      required: false,
      options: [],
    },
  ];
  const templateId =
    (await listTemplates()).find((t) => t.name === "Readiness Check")?.id ??
    (await createTemplate(actor, { name: "Readiness Check", fields })).id;
  const launched = await launchRequest(actor, {
    name: OPEN_REQUEST,
    description:
      "Confirm each project's go-live date and status for the Q4 readiness review.",
    deadlineDate: dateFromDaysFromToday(14),
    approvalLevels: [...DEFAULT_APPROVAL_LEVELS],
    groupId: group.id,
    memberIds: [member.id],
    template: { kind: "existing", templateId },
    prefill: null,
  });
  if (!launched.ok)
    throw new Error(`Seeding "${OPEN_REQUEST}": ${launched.message}`);
}

const REVIEW_REQUEST = "Q4 Risk Review";

/**
 * Epic 4 — an open request on the Readiness Check template whose worksheets went through the real
 * review cycle: Aisha's waits for Head, Rahim's for DD (Head approved), and Bryan's was returned by
 * DD (it resumes at DD when he resubmits).
 */
async function seedReviewRequest(
  group: GroupWithMembers,
  ids: Map<string, { userId: string; personId: string }>,
  names: Map<string, string>,
) {
  if ((await listRequests()).some((r) => r.name === REVIEW_REQUEST)) return;
  const template = (await listTemplates()).find(
    (t) => t.name === "Readiness Check",
  );
  const fieldIds =
    template && fieldIdsByName(template.fields, ["Go-live date", "Status"]);
  if (!template || !fieldIds) return;
  const officers = ["aisha.rahman", "rahim.osman", "bryan.koh"];
  const launched = await launchRequest(null, {
    name: REVIEW_REQUEST,
    description: "Flag delivery risks for the Q4 portfolio review.",
    deadlineDate: dateFromDaysFromToday(10),
    approvalLevels: [...DEFAULT_APPROVAL_LEVELS],
    groupId: group.id,
    memberIds: group.members
      .filter((m) => officers.some((o) => ids.get(o)?.personId === m.personId))
      .map((m) => m.id),
    template: { kind: "existing", templateId: template.id },
    prefill: null,
  });
  if (!launched.ok)
    throw new Error(`Seeding "${REVIEW_REQUEST}": ${launched.message}`);
  const request = (await getRequestByRef(launched.ref))!;
  const worksheets = await listTracking(request.id);
  const as = (handle: string) => {
    const { userId, personId } = ids.get(handle)!;
    return {
      actor: { id: userId, label: names.get(handle)! },
      user: { personId, isPmo: false },
    };
  };
  const decide = async (
    worksheetId: string,
    handle: string,
    decision: "approve" | "return",
    remark: string | null = null,
  ) => {
    const { actor, user } = as(handle);
    const decided = await decideSubmission(
      actor,
      worksheetId,
      user,
      decision,
      remark,
    );
    if (!decided.ok) throw new Error(`Seeding a decision: ${decided.message}`);
  };

  for (const [index, handle] of officers.entries()) {
    const worksheet = worksheets.find(
      (w) => w.officerPersonId === ids.get(handle)?.personId,
    );
    if (!worksheet) continue;
    const { actor, user } = as(handle);
    const values = await saveWorksheetValues(
      actor,
      worksheet.id,
      user,
      {
        [fieldIds["Go-live date"]]: `2027-0${index + 2}-15`,
        [fieldIds["Status"]]: index === 2 ? "At risk" : "On track",
      },
      0,
    );
    if (!values.ok) throw new Error(`Seeding values: ${values.message}`);
    const details = await saveSubmissionDetails(
      worksheet.id,
      user,
      {
        project: ["HR Portal 3", "Payroll Modernisation", "NGVTSS"][index],
        chain: DEMO_CHAIN.map((approver) => ids.get(approver)!.personId),
      },
      values.revision,
    );
    if (!details.ok) throw new Error(`Seeding details: ${details.message}`);
    const submitted = await submitWorksheet(
      actor,
      worksheet.id,
      user,
      details.revision,
    );
    if (!submitted.ok) throw new Error(`Seeding submit: ${submitted.message}`);
    if (handle === "aisha.rahman") continue;
    await decide(worksheet.id, "head.lim", "approve");
    if (handle === "bryan.koh")
      await decide(
        worksheet.id,
        "dd.faisal",
        "return",
        "Confirm the go-live date with the vendor before this goes to the Director.",
      );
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
    if (!created.ok) throw new Error(`Seeding ${email}: ${created.message}`);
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
  const names = new Map(DEMO.map((d) => [d.handle, d.name]));

  // 2.1 — a request goes to one group of officers (PMCs), each of whom gets one worksheet and
  // picks its project and approvers themselves (3.4). "Project Reporting" holds every demo
  // officer, so a request to all of it can pre-fill from the previous one or from
  // docs/sample-data/template-import.csv.
  const groups: { name: string; description: string; members: string[] }[] = [
    {
      name: "Project Reporting",
      description: "Every PMC who reports to the PMG dashboard",
      members: [
        "sarah.tan",
        "aisha.rahman",
        "rahim.osman",
        "bryan.koh",
        "nicole.chua",
      ],
    },
  ];
  for (const g of groups) {
    if (await groupNameTaken(g.name)) continue;
    const created = await createGroup(actor, {
      name: g.name,
      description: g.description,
      members: g.members.map((handle) => ({
        person: { personId: p(handle) },
      })),
    });
    if (!created.ok)
      throw new Error(`Seeding group "${g.name}": ${created.message}`);
  }
  const reporting = (await listGroupsWithMembers()).find(
    (g) => g.name === "Project Reporting",
  );
  if (!reporting) throw new Error('The "Project Reporting" group is missing');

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
    });
    templateIds.set("Metrics", id);
  }
  await seedPreviousRequest(actor, reporting, p);
  await seedOpenRequest(actor, reporting, p);
  // Approvers need active accounts, which only SEED_PASSWORD gives the demo accounts.
  if (passwordHash) await seedReviewRequest(reporting, ids, names);
  else
    console.info(
      `Skipped "${REVIEW_REQUEST}": set SEED_PASSWORD so its approvers have active accounts.`,
    );
  console.info(
    password
      ? "Seeded. Demo accounts use SEED_PASSWORD."
      : "Seeded. Open the links above to set demo passwords.",
  );
  console.info(
    `Start the demo as pat.pmo@example.gov.sg (see docs/DEMO.md): New Request, with "${PREVIOUS_REQUEST}" as the pre-fill source.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
