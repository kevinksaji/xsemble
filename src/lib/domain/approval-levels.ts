import { z } from "zod";

/**
 * 2.1 — a request's approval levels, in order (Head, then DD, then Director): who must approve a
 * worksheet before it reaches the PMO. The PMO sets them at launch; the request keeps a frozen
 * copy, like its template fields. A level is identified by its position.
 */
export type ApprovalLevel = { name: string };

export const DEFAULT_APPROVAL_LEVELS: readonly ApprovalLevel[] = [
  { name: "Head" },
  { name: "DD" },
  { name: "Director" },
];

export const MAX_APPROVAL_LEVELS = 10;
const MAX_LEVEL_NAME_LENGTH = 60;

type LevelRuleIssue = { index: number | null; message: string };

/**
 * 2.1 — the rules every list of levels obeys: at least one and at most ten, each named (at most
 * 60 characters), names unique ignoring case. Shared by the launch form and the server.
 */
export function levelRuleIssues(
  levels: readonly ApprovalLevel[],
): LevelRuleIssue[] {
  const issues: LevelRuleIssue[] = [];
  if (levels.length === 0)
    issues.push({ index: null, message: "Add at least one approval level" });
  if (levels.length > MAX_APPROVAL_LEVELS)
    issues.push({
      index: null,
      message: `A request can have at most ${MAX_APPROVAL_LEVELS} approval levels`,
    });
  const seen = new Set<string>();
  levels.forEach((level, index) => {
    const name = level.name.trim();
    const label = `Level ${index + 1}`;
    if (!name) issues.push({ index, message: `${label} needs a name` });
    else if (name.length > MAX_LEVEL_NAME_LENGTH)
      issues.push({
        index,
        message: `${label} name is too long (max ${MAX_LEVEL_NAME_LENGTH} characters)`,
      });
    else if (seen.has(name.toLowerCase()))
      issues.push({ index, message: `Two levels are called "${name}"` });
    seen.add(name.toLowerCase());
  });
  return issues;
}

/** 2.1 — a request's levels as the launch form and action take them, checked by `levelRuleIssues`. */
export const approvalLevelsSchema = z
  .array(z.object({ name: z.string().trim() }))
  .superRefine((levels, ctx) => {
    for (const { index, message } of levelRuleIssues(levels))
      ctx.addIssue({
        code: "custom",
        path: index === null ? [] : [index, "name"],
        message,
      });
  });

type ChainRuleIssue = {
  level: number;
  rule: "missing" | "self" | "repeated";
};

/**
 * 3.4 — the chain an officer picks: one approver per level, never the officer, and nobody at two
 * levels. `chain[i]` is the person chosen for level i (null: not chosen yet). Whether each has an
 * active account needs the database, so the repository checks that.
 */
export function chainRuleIssues(
  chain: readonly (string | null)[],
  levels: number,
  officerPersonId: string,
): ChainRuleIssue[] {
  const issues: ChainRuleIssue[] = [];
  const seen = new Set<string>();
  for (let level = 0; level < levels; level++) {
    const personId = chain[level] ?? null;
    if (!personId) issues.push({ level, rule: "missing" });
    else if (personId === officerPersonId) issues.push({ level, rule: "self" });
    else if (seen.has(personId)) issues.push({ level, rule: "repeated" });
    if (personId) seen.add(personId);
  }
  return issues;
}
