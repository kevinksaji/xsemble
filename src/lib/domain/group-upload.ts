import { z } from "zod";

import { type RawCell, rawToText } from "./excel-import";

/**
 * 2.3 — Name, Email and Department columns. A person is identified by email, so it is required,
 * and each officer is listed once. Officers choose their own project and Approving Officer on
 * their worksheet (3.4), so the group doesn't hold them.
 */
export type GroupUploadRow = {
  line: number;
  name: string;
  email: string;
  department: string | null;
};

export type GroupUploadResult = { members: GroupUploadRow[]; errors: string[] };

const COLUMN_ALIASES: Record<keyof Omit<GroupUploadRow, "line">, string[]> = {
  name: ["name", "officer", "officer name", "full name", "pmc"],
  email: ["email", "email address", "e-mail"],
  department: ["department", "dept", "division"],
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
  if (errors.length) return { members: [], errors };

  const cell = (row: RawCell[], key: keyof typeof col) =>
    col[key] >= 0 ? rawToText(row[col[key]] ?? null) : "";
  const members: GroupUploadRow[] = [];
  const emailRows = new Map<string, number>(); // email → first row that used it
  rows.forEach((row, i) => {
    const line = i + 2; // header is line 1
    if (row.every((c) => rawToText(c) === "")) return;
    const name = cell(row, "name");
    const email = cell(row, "email");
    if (!name) return void errors.push(`Row ${line}: Name is blank`);
    if (!emailSchema.safeParse(email).success)
      return void errors.push(
        email
          ? `Row ${line}: "${email}" is not a valid email`
          : `Row ${line}: Email is blank for ${name}`,
      );
    const first = emailRows.get(email.toLowerCase());
    if (first !== undefined)
      return void errors.push(
        `Row ${line}: ${name} is already listed (row ${first}). Each officer is listed once`,
      );
    emailRows.set(email.toLowerCase(), line);
    members.push({
      line,
      name,
      email,
      department: cell(row, "department") || null,
    });
  });
  if (members.length === 0 && errors.length === 0)
    errors.push("The file has no member rows");
  return { members, errors };
}
