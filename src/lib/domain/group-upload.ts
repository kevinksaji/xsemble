import { z } from "zod";

import { type RawCell, rawToText } from "./excel-import";
import { projectKey } from "./project";

/**
 * 2.3 — Name, Email, Department, Project, Approver and Approver Email columns. A person is
 * identified by email, so both emails are required. Each project has one officer and one approver
 * (2.3), so a project can be listed once and every row needs an approver other than the
 * officer.
 */
export type GroupUploadRow = {
  line: number;
  name: string;
  email: string;
  department: string | null;
  project: string;
  approver: string;
  approverEmail: string;
};

export type GroupUploadResult = { members: GroupUploadRow[]; errors: string[] };

const COLUMN_ALIASES: Record<keyof Omit<GroupUploadRow, "line">, string[]> = {
  name: ["name", "officer", "officer name", "full name"],
  email: ["email", "email address", "e-mail"],
  department: ["department", "dept", "division"],
  project: ["project", "project name", "project title"],
  approver: ["approver", "approving officer", "ao", "reporting officer"],
  approverEmail: [
    "approver email",
    "approving officer email",
    "ao email",
    "reporting officer email",
  ],
};

const emailSchema = z.email();

export function parseGroupUpload(
  headers: RawCell[],
  rows: RawCell[][],
): GroupUploadResult {
  const normalised = headers.map((h) => rawToText(h).toLowerCase());
  const col = Object.fromEntries(
    Object.entries(COLUMN_ALIASES).map(([key, aliases]) => [
      key,
      normalised.findIndex((h) => aliases.includes(h)),
    ]),
  ) as Record<keyof typeof COLUMN_ALIASES, number>;

  const errors: string[] = [];
  if (col.name < 0) errors.push('Missing a "Name" column');
  if (col.email < 0) errors.push('Missing an "Email" column');
  if (col.project < 0) errors.push('Missing a "Project" column');
  if (col.approver < 0) errors.push('Missing an "Approver" column');
  if (col.approverEmail < 0) errors.push('Missing an "Approver Email" column');
  if (errors.length) return { members: [], errors };

  const cell = (row: RawCell[], key: keyof typeof col) =>
    col[key] >= 0 ? rawToText(row[col[key]] ?? null) : "";
  const members: GroupUploadRow[] = [];
  const projectRows = new Map<string, number>(); // project → first row that used it
  rows.forEach((row, i) => {
    const line = i + 2; // header is line 1
    if (row.every((c) => rawToText(c) === "")) return;
    const name = cell(row, "name");
    const project = cell(row, "project");
    const approver = cell(row, "approver");
    const email = cell(row, "email");
    const approverEmail = cell(row, "approverEmail");
    if (!name) return void errors.push(`Row ${line}: Name is blank`);
    if (!project)
      return void errors.push(`Row ${line}: Project is blank for ${name}`);
    if (!approver)
      return void errors.push(`Row ${line}: Approver is blank for ${project}`);
    for (const [who, value] of [
      [name, email],
      [approver, approverEmail],
    ])
      if (!emailSchema.safeParse(value).success)
        return void errors.push(
          value
            ? `Row ${line}: "${value}" is not a valid email`
            : `Row ${line}: Email is blank for ${who}`,
        );
    if (approverEmail.toLowerCase() === email.toLowerCase())
      return void errors.push(
        `Row ${line}: ${name} can't be their own approver for ${project}`,
      );
    const first = projectRows.get(projectKey(project));
    if (first !== undefined)
      return void errors.push(
        `Row ${line}: ${project} is already assigned (row ${first}). Each project has one officer`,
      );
    projectRows.set(projectKey(project), line);
    members.push({
      line,
      name,
      email,
      department: cell(row, "department") || null,
      project,
      approver,
      approverEmail,
    });
  });
  if (members.length === 0 && errors.length === 0)
    errors.push("The file has no member rows");
  return { members, errors };
}
