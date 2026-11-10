/**
 * Officers (PMCs) are matched by name, ignoring case and spacing ("Sarah Tan" is " sarah  tan").
 * 2.1 — a request gives each officer one worksheet, whose first column (the PMC) is their name,
 * and pre-filling only works when the recipients are exactly the source's officers.
 */
export function nameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/** In a spreadsheet of worksheets, the first column names the PMC (the officer). */
export const PMC_COLUMN = 0;

/** The heading of the worksheet's built-in first column. */
export const PMC_HEADER = "PMC";

/**
 * Names that appear more than once (as first written), in order. Blank names are ignored: they
 * name no officer, so they're reported separately by whoever collects them.
 */
export function repeatedNames(names: string[]): string[] {
  const firstSeen = new Map<string, string>();
  const repeated = new Set<string>();
  for (const name of names) {
    const key = nameKey(name);
    if (!key) continue;
    if (firstSeen.has(key)) repeated.add(key);
    else firstSeen.set(key, name.trim());
  }
  return [...repeated].map((key) => firstSeen.get(key)!);
}

/** The members (anything with a name) who are one of the `names`. */
export function onOfficers<T extends { name: string }>(
  members: T[],
  names: string[],
): T[] {
  const wanted = new Set(names.map(nameKey));
  return members.filter((m) => wanted.has(nameKey(m.name)));
}

/** How a set of selected recipients lines up with a pre-fill source's officers. */
export type OfficerComparison = {
  /** In the source, but not among the selected recipients. */
  missing: string[];
  /** Selected recipients the source doesn't have. */
  extra: string[];
  /** Selected recipients who share a name, so a source row can't tell them apart. */
  ambiguous: string[];
  /** Nothing missing, extra or ambiguous. */
  exact: boolean;
};

/** Compares the source's officers with the selected recipients' names (as first written). */
export function compareOfficers(
  source: string[],
  selected: string[],
): OfficerComparison {
  const keys = (names: string[]) => new Set(names.map(nameKey));
  const inSource = keys(source);
  const inSelected = keys(selected);
  const only = (names: string[], other: Set<string>) => {
    const seen = new Set<string>();
    return names.filter((n) => {
      const key = nameKey(n);
      if (!key || other.has(key) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };
  const missing = only(source, inSelected);
  const extra = only(selected, inSource);
  const ambiguous = repeatedNames(selected);
  return {
    missing,
    extra,
    ambiguous,
    exact: missing.length === 0 && extra.length === 0 && ambiguous.length === 0,
  };
}

/** The lines shown (and returned by the server) when pre-fill doesn't match exactly. */
export function mismatchProblems(
  sourceName: string,
  comparison: OfficerComparison,
): string[] {
  if (comparison.exact) return [];
  return [
    ...(comparison.missing.length || comparison.extra.length
      ? [
          `Pre-fill from ${sourceName} needs the selected recipients to be exactly its officers (the PMC column). Create a group first.`,
        ]
      : []),
    ...(comparison.missing.length
      ? [`Not a selected recipient: ${comparison.missing.join(", ")}`]
      : []),
    ...(comparison.extra.length
      ? [`Not in ${sourceName}: ${comparison.extra.join(", ")}`]
      : []),
    ...(comparison.ambiguous.length
      ? [
          `More than one recipient is called ${comparison.ambiguous.join(", ")}, so ${sourceName}'s rows cannot be matched to them`,
        ]
      : []),
  ];
}
