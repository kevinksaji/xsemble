/**
 * Projects are identified by name, ignoring case and spacing ("HR Portal 2" is " hr  portal 2").
 * 2.3 — in one group and in one request each project has exactly one officer, and
 * pre-filling only works when the recipients' projects match the source's projects exactly.
 */
export function projectKey(project: string): string {
  return project.trim().toLowerCase().replace(/\s+/g, " ");
}

/** In a spreadsheet of projects, the first column names the project. */
export const PROJECT_COLUMN = 0;

/**
 * Names that appear more than once (as first written), in order. Blank names are ignored: they
 * name no project, so they're reported separately by whoever collects them.
 */
export function repeatedProjects(projects: string[]): string[] {
  const firstSeen = new Map<string, string>();
  const repeated = new Set<string>();
  for (const name of projects) {
    const key = projectKey(name);
    if (!key) continue;
    if (firstSeen.has(key)) repeated.add(key);
    else firstSeen.set(key, name.trim());
  }
  return [...repeated].map((key) => firstSeen.get(key)!);
}

/** The members (anything with a project) who are on one of `projects`. */
export function onProjects<T extends { project: string }>(
  members: T[],
  projects: string[],
): T[] {
  const wanted = new Set(projects.map(projectKey));
  return members.filter((m) => wanted.has(projectKey(m.project)));
}

/** How a set of selected recipients' projects lines up with a pre-fill source's projects. */
export type ProjectComparison = {
  /** In the source, but no selected recipient is on it. */
  missing: string[];
  /** Selected recipients on a project the source doesn't have. */
  extra: string[];
  /** Nothing missing and nothing extra. */
  exact: boolean;
};

/** Compares the source's projects with the selected recipients' (names as first written). */
export function compareProjects(
  source: string[],
  selected: string[],
): ProjectComparison {
  const keys = (names: string[]) => new Set(names.map(projectKey));
  const inSource = keys(source);
  const inSelected = keys(selected);
  const only = (names: string[], other: Set<string>) => {
    const seen = new Set<string>();
    return names.filter((n) => {
      const key = projectKey(n);
      if (!key || other.has(key) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };
  const missing = only(source, inSelected);
  const extra = only(selected, inSource);
  return { missing, extra, exact: missing.length === 0 && extra.length === 0 };
}

/** The lines shown (and returned by the server) when pre-fill doesn't match exactly. */
export function mismatchProblems(
  sourceName: string,
  comparison: ProjectComparison,
): string[] {
  if (comparison.exact) return [];
  return [
    `Pre-fill from ${sourceName} needs a group whose selected recipients are on exactly its projects. Create a group first.`,
    ...(comparison.missing.length
      ? [`No recipient on: ${comparison.missing.join(", ")}`]
      : []),
    ...(comparison.extra.length
      ? [`Not in ${sourceName}: ${comparison.extra.join(", ")}`]
      : []),
  ];
}
