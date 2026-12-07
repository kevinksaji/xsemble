/**
 * Local demo data for the approval flow (see docs/DEMO.md): demo accounts, one "Project Reporting"
 * group, one "Project Status" template, and two open requests whose worksheets sit at every stage of
 * their approval chain. Every stage is reached through the real workflow (save, submit, approve,
 * return, resubmit), so statuses, approval progress, remarks and the audit history all match.
 *
 * - "Q4 Project Status" (Head → DD → Director): a draft, one worksheet with each level, and one
 *   returned by DD.
 * - "Q4 Budget Confirmation" (Head → Director, due in two days): one approved, one with Head, and
 *   one resubmitted after the Director returned it.
 * - "Q3 Project Status" (Head → DD → Director): a past request, its deadline a month ago, closed
 *   by the deadline sweep: one approved, the rest auto-approved.
 *
 * Human-only and local-only: refuses to run against a non-local database.
 *
 *   SEED_PASSWORD="a-long-local-password" npm run seed   # every demo account gets this password
 */
import "dotenv/config";

import { eq, sql } from "drizzle-orm";

import { collationRequests, people, submissions, users } from "@/db/schema";
import { env } from "@/env";
import { hashPassword } from "@/lib/auth/password";
import { closeDb, getDb } from "@/lib/db";
import {
  type ApprovalLevel,
  DEFAULT_APPROVAL_LEVELS,
} from "@/lib/domain/approval-levels";
import { dateFromDaysFromToday } from "@/lib/domain/deadline";
import { newFieldId, type TemplateField } from "@/lib/domain/fields";
import type { WorksheetValues } from "@/lib/domain/worksheet";
import { createAccount } from "@/repositories/accounts";
import { decideSubmission } from "@/repositories/approvals";
import { processDueDeadlines } from "@/repositories/deadlines";
import {
  createGroup,
  groupNameTaken,
  type GroupWithMembers,
  listGroupsWithMembers,
} from "@/repositories/groups";
import { launchRequest } from "@/repositories/launch";
import { addRemark } from "@/repositories/remarks";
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

// ─── People ─────────────────────────────────────────────────────────────────────

const DEMO = [
  { handle: "pat.pmo", name: "Pat Lim", department: "PMO", isPmo: true },
  { handle: "sarah.tan", name: "Sarah Tan", department: "HR Systems" },
  { handle: "aisha.rahman", name: "Aisha Rahman", department: "HR Systems" },
  { handle: "rahim.osman", name: "Rahim Osman", department: "HR Systems" },
  { handle: "bryan.koh", name: "Bryan Koh", department: "Vessel Traffic" },
  { handle: "nicole.chua", name: "Nicole Chua", department: "Border Ops" },
  { handle: "head.lim", name: "Head Lim", department: "HR Systems" },
  {
    handle: "dd.faisal",
    name: "Deputy Director Faisal",
    department: "Central",
  },
  { handle: "director.chen", name: "Director Chen", department: "Central" },
] as const;

type Handle = (typeof DEMO)[number]["handle"];

const OFFICERS: Handle[] = [
  "sarah.tan",
  "aisha.rahman",
  "rahim.osman",
  "bryan.koh",
  "nicole.chua",
];

type Account = { userId: string; personId: string; name: string };

function assertLocal() {
  const host = new URL(env.DATABASE_URL).hostname;
  if (!["localhost", "127.0.0.1", "db", "postgres"].includes(host)) {
    throw new Error(`Refusing to seed non-local database host "${host}".`);
  }
}

/** Creates each demo account, active with `passwordHash`, or reuses it if it already exists. */
async function seedAccounts(
  passwordHash: string,
): Promise<Map<Handle, Account>> {
  const accounts = new Map<Handle, Account>();
  for (const d of DEMO) {
    const email = `${d.handle}@example.gov.sg`;
    const [known] = await getDb()
      .select({ userId: users.id, personId: users.personId })
      .from(people)
      .innerJoin(users, eq(users.personId, people.id))
      .where(eq(sql`lower(${people.email})`, email));
    if (known) {
      accounts.set(d.handle, { ...known, name: d.name });
      continue;
    }
    const created = await createAccount(null, {
      person: { name: d.name, email, department: d.department },
      isPmo: "isPmo" in d && d.isPmo,
    });
    if (!created.ok) throw new Error(`Seeding ${email}: ${created.message}`);
    const [user] = await getDb()
      .update(users)
      .set({ passwordHash, status: "active" })
      .where(eq(users.id, created.userId))
      .returning({ personId: users.personId });
    accounts.set(d.handle, {
      userId: created.userId,
      personId: user.personId,
      name: d.name,
    });
  }
  return accounts;
}

// ─── Group and template ─────────────────────────────────────────────────────────

const GROUP = "Project Reporting";

async function seedGroup(
  accounts: Map<Handle, Account>,
): Promise<GroupWithMembers> {
  if (!(await groupNameTaken(GROUP))) {
    const created = await createGroup(null, {
      name: GROUP,
      description: "Every PMC who reports to the PMG dashboard",
      members: OFFICERS.map((handle) => ({
        person: { personId: accounts.get(handle)!.personId },
      })),
    });
    if (!created.ok) throw new Error(`Seeding "${GROUP}": ${created.message}`);
  }
  const group = (await listGroupsWithMembers()).find((g) => g.name === GROUP);
  if (!group) throw new Error(`The "${GROUP}" group is missing`);
  return group;
}

const TEMPLATE = "Project Status";

const FIELD_NAMES = ["Go-live date", "Status", "Budget", "Notes"] as const;
type FieldName = (typeof FIELD_NAMES)[number];

async function seedTemplate(): Promise<{
  id: string;
  fieldIds: Record<FieldName, string>;
}> {
  const existing = (await listTemplates()).find((t) => t.name === TEMPLATE);
  const fields: TemplateField[] = existing?.fields ?? [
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
      name: "Budget",
      type: "currency",
      required: true,
      options: [],
    },
    {
      id: newFieldId(),
      name: "Notes",
      type: "text",
      required: false,
      options: [],
    },
  ];
  const id =
    existing?.id ?? (await createTemplate(null, { name: TEMPLATE, fields })).id;
  const fieldIds = Object.fromEntries(
    FIELD_NAMES.map((name) => {
      const field = fields.find((f) => f.name === name);
      if (!field)
        throw new Error(
          `The "${TEMPLATE}" template has older columns. Run \`npm run db:reset\` to rebuild the demo data.`,
        );
      return [name, field.id];
    }),
  ) as Record<FieldName, string>;
  return { id, fieldIds };
}

// ─── Requests and the steps each worksheet went through ─────────────────────────

/** What happened to a worksheet, in order, each step by the person who took it. */
type Step =
  | { do: "remark"; by: Handle; text: string }
  | { do: "submit" }
  | { do: "approve"; by: Handle }
  | { do: "return"; by: Handle; remark: string }
  | {
      do: "edit";
      by: Handle;
      values: Partial<Record<FieldName, string | number>>;
    };

type WorksheetScript = {
  officer: Handle;
  project: string;
  values: Partial<Record<FieldName, string | number>>;
  steps: Step[];
};

type RequestScript = {
  name: string;
  description: string;
  daysToDeadline: number;
  /** A past request: once seeded, its deadline moves this many days back and the sweep closes it. */
  closedDaysAgo?: number;
  levels: ApprovalLevel[];
  /** The approver each officer picks, by level. */
  chain: Handle[];
  worksheets: WorksheetScript[];
};

const REQUESTS: RequestScript[] = [
  {
    name: "Q4 Project Status",
    description:
      "Confirm each project's go-live date, status and budget for the Q4 portfolio review.",
    daysToDeadline: 10,
    levels: [...DEFAULT_APPROVAL_LEVELS],
    chain: ["head.lim", "dd.faisal", "director.chen"],
    worksheets: [
      {
        // Draft: filled in, project and approvers chosen, not yet submitted.
        officer: "sarah.tan",
        project: "HR Portal 2",
        values: {
          "Go-live date": "2027-03-01",
          Status: "On track",
          Budget: 1_250_000,
        },
        steps: [],
      },
      {
        // With Head (level 1 of 3), with a remark the officer wrote before submitting.
        officer: "aisha.rahman",
        project: "HR Portal 3",
        values: {
          "Go-live date": "2027-02-15",
          Status: "On track",
          Budget: 860_000,
          Notes: "Includes the vendor change request approved in October.",
        },
        steps: [
          {
            do: "remark",
            by: "aisha.rahman",
            text: "The budget includes the vendor change request approved in October.",
          },
          { do: "submit" },
        ],
      },
      {
        // With DD (level 2 of 3): Head corrected the budget, then approved.
        officer: "rahim.osman",
        project: "Payroll Modernisation",
        values: {
          "Go-live date": "2027-04-30",
          Status: "At risk",
          Budget: 2_400_000,
          Notes: "Data migration is behind by three weeks.",
        },
        steps: [
          { do: "submit" },
          { do: "edit", by: "head.lim", values: { Budget: 2_450_000 } },
          {
            do: "remark",
            by: "head.lim",
            text: "I corrected the budget to include the extra licences we agreed on.",
          },
          { do: "approve", by: "head.lim" },
        ],
      },
      {
        // With Director (level 3 of 3): Head and DD approved.
        officer: "nicole.chua",
        project: "Border Ops Radar",
        values: {
          "Go-live date": "2027-01-20",
          Status: "On track",
          Budget: 3_100_000,
        },
        steps: [
          { do: "submit" },
          { do: "approve", by: "head.lim" },
          { do: "approve", by: "dd.faisal" },
        ],
      },
      {
        // Returned by DD: back with the officer; resubmitting goes straight to DD.
        officer: "bryan.koh",
        project: "NGVTSS",
        values: {
          "Go-live date": "2027-06-30",
          Status: "Delayed",
          Budget: 5_800_000,
        },
        steps: [
          { do: "submit" },
          { do: "approve", by: "head.lim" },
          {
            do: "return",
            by: "dd.faisal",
            remark:
              "Confirm the go-live date with the vendor before this goes to the Director.",
          },
        ],
      },
    ],
  },
  {
    name: "Q4 Budget Confirmation",
    description:
      "Confirm the approved budget for each project before year end.",
    daysToDeadline: 2,
    levels: [{ name: "Head" }, { name: "Director" }],
    chain: ["head.lim", "director.chen"],
    worksheets: [
      {
        // Approved at every level: the request's Master Worksheet shows this line.
        officer: "sarah.tan",
        project: "HR Portal 2",
        values: {
          "Go-live date": "2027-03-01",
          Status: "On track",
          Budget: 1_250_000,
        },
        steps: [
          { do: "submit" },
          { do: "approve", by: "head.lim" },
          { do: "approve", by: "director.chen" },
        ],
      },
      {
        // With Head (level 1 of 2).
        officer: "rahim.osman",
        project: "Payroll Modernisation",
        values: {
          "Go-live date": "2027-04-30",
          Status: "At risk",
          Budget: 2_450_000,
        },
        steps: [{ do: "submit" }],
      },
      {
        // Resubmitted: the Director returned it, Bryan fixed it, and it went straight back to the
        // Director (Head's approval kept).
        officer: "bryan.koh",
        project: "NGVTSS",
        values: {
          "Go-live date": "2027-06-30",
          Status: "Delayed",
          Budget: 5_800_000,
        },
        steps: [
          { do: "submit" },
          { do: "approve", by: "head.lim" },
          {
            do: "return",
            by: "director.chen",
            remark:
              "The budget does not match the revised contract. Update it and resubmit.",
          },
          { do: "edit", by: "bryan.koh", values: { Budget: 6_150_000 } },
          {
            do: "remark",
            by: "bryan.koh",
            text: "Updated to the revised contract value of $6,150,000.",
          },
          { do: "submit" },
        ],
      },
    ],
  },
  {
    name: "Q3 Project Status",
    description:
      "Confirm each project's go-live date, status and budget for the Q3 portfolio review.",
    daysToDeadline: 10,
    closedDaysAgo: 30,
    levels: [...DEFAULT_APPROVAL_LEVELS],
    chain: ["head.lim", "dd.faisal", "director.chen"],
    worksheets: [
      {
        // Approved at every level before the deadline.
        officer: "sarah.tan",
        project: "HR Portal 2",
        values: {
          "Go-live date": "2027-03-01",
          Status: "On track",
          Budget: 1_200_000,
        },
        steps: [
          { do: "submit" },
          { do: "approve", by: "head.lim" },
          { do: "approve", by: "dd.faisal" },
          { do: "approve", by: "director.chen" },
        ],
      },
      {
        // Still with DD at the deadline: auto-approved.
        officer: "rahim.osman",
        project: "Payroll Modernisation",
        values: {
          "Go-live date": "2027-04-30",
          Status: "On track",
          Budget: 2_300_000,
        },
        steps: [{ do: "submit" }, { do: "approve", by: "head.lim" }],
      },
      {
        // Never submitted, but filled in: auto-approved at the deadline.
        officer: "bryan.koh",
        project: "NGVTSS",
        values: {
          "Go-live date": "2027-06-30",
          Status: "Delayed",
          Budget: 5_600_000,
        },
        steps: [],
      },
    ],
  },
];

/** The worksheet's current revision: every write names the one it starts from. */
async function revisionOf(id: string): Promise<number> {
  const [row] = await getDb()
    .select({ revision: submissions.revision })
    .from(submissions)
    .where(eq(submissions.id, id));
  return row.revision;
}

/** The worksheet's current turn: a remark is written in the turn it was checked against. */
async function turnOf(id: string): Promise<number> {
  const [row] = await getDb()
    .select({ turn: submissions.turn })
    .from(submissions)
    .where(eq(submissions.id, id));
  return row.turn;
}

function check<T extends { ok: boolean }>(
  result: T,
  what: string,
): asserts result is Extract<T, { ok: true }> {
  if (!result.ok)
    throw new Error(
      `Seeding ${what}: ${"message" in result ? result.message : "refused"}`,
    );
}

async function seedRequest(
  script: RequestScript,
  group: GroupWithMembers,
  template: { id: string; fieldIds: Record<FieldName, string> },
  accounts: Map<Handle, Account>,
) {
  if ((await listRequests()).some((r) => r.name === script.name)) return;
  const account = (handle: Handle) => accounts.get(handle)!;
  const as = (handle: Handle) => ({
    actor: { id: account(handle).userId, label: account(handle).name },
    user: { personId: account(handle).personId, role: "member" as const },
  });
  const valuesOf = (
    values: Partial<Record<FieldName, string | number>>,
  ): WorksheetValues =>
    Object.fromEntries(
      Object.entries(values).map(([name, value]) => [
        template.fieldIds[name as FieldName],
        value,
      ]),
    );

  const officerIds = new Set(
    script.worksheets.map((w) => account(w.officer).personId),
  );
  const launched = await launchRequest(null, {
    name: script.name,
    description: script.description,
    deadlineDate: dateFromDaysFromToday(script.daysToDeadline),
    approvalLevels: script.levels,
    groupId: group.id,
    memberIds: group.members
      .filter((m) => officerIds.has(m.personId))
      .map((m) => m.id),
    template: { kind: "existing", templateId: template.id },
    prefill: null,
  });
  check(launched, `"${script.name}"`);
  const request = (await getRequestByRef(launched.ref))!;
  const worksheets = await listTracking(request.id);

  for (const w of script.worksheets) {
    const id = worksheets.find(
      (row) => row.officerPersonId === account(w.officer).personId,
    )!.id;
    const officer = as(w.officer);
    const what = `${account(w.officer).name}'s "${script.name}"`;

    const saved = await saveWorksheetValues(
      officer.actor,
      id,
      officer.user,
      valuesOf(w.values),
      await revisionOf(id),
    );
    check(saved, what);
    const details = await saveSubmissionDetails(
      id,
      officer.user,
      {
        project: w.project,
        chain: script.chain.map((handle) => account(handle).personId),
      },
      saved.revision,
    );
    check(details, what);

    let values = { ...w.values };
    for (const step of w.steps) {
      switch (step.do) {
        case "remark":
          check(
            await addRemark(
              id,
              account(step.by).userId,
              step.text,
              await turnOf(id),
            ),
            what,
          );
          break;
        case "submit":
          check(
            await submitWorksheet(
              officer.actor,
              id,
              officer.user,
              await revisionOf(id),
            ),
            what,
          );
          break;
        case "edit": {
          values = { ...values, ...step.values };
          const { actor, user } = as(step.by);
          check(
            await saveWorksheetValues(
              actor,
              id,
              user,
              valuesOf(values),
              await revisionOf(id),
            ),
            what,
          );
          break;
        }
        case "approve":
        case "return": {
          const { actor, user } = as(step.by);
          check(
            await decideSubmission(
              actor,
              id,
              user,
              step.do,
              step.do === "return" ? step.remark : null,
            ),
            what,
          );
          break;
        }
      }
    }
  }

  // A past request: launch only takes future deadlines, so the deadline moves back afterwards and
  // the sweep closes the request as it would have then (5.1).
  if (script.closedDaysAgo !== undefined) {
    await getDb()
      .update(collationRequests)
      .set({ deadlineDate: dateFromDaysFromToday(-script.closedDaysAgo) })
      .where(eq(collationRequests.id, request.id));
    await processDueDeadlines();
  }
}

async function main() {
  assertLocal();
  const password = process.env.SEED_PASSWORD;
  // Approvers must hold active accounts to be chosen and to decide, so every account needs one.
  if (!password || password.length < 12)
    throw new Error(
      "Set SEED_PASSWORD (at least 12 characters) in .env: every demo account signs in with it.",
    );
  const accounts = await seedAccounts(await hashPassword(password));
  const group = await seedGroup(accounts);
  const template = await seedTemplate();
  for (const request of REQUESTS)
    await seedRequest(request, group, template, accounts);

  console.info("Seeded. Every demo account signs in with SEED_PASSWORD.");
  console.info(
    "See docs/DEMO.md: sign in as pat.pmo@example.gov.sg for the PMO view, or as an approver (head.lim, dd.faisal, director.chen) to see their queue.",
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
