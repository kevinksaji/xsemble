import type { PrefillRow } from "./prefill-rows";
import { projectKey } from "./project";
import type { WorksheetValues } from "./worksheet";

/**
 * Where a worksheet stands against the pre-fill source (2.7, 2.10): the launch needs the
 * recipients and the source to be on exactly the same projects.
 */
export type WorksheetRowStatus =
  /** A recipient's worksheet, and there is no pre-fill source. */
  | "blank"
  /** A recipient whose project the source has: starts with the source's values. */
  | "prefilled"
  /** A source row no recipient is on. */
  | "no_recipient"
  /** A recipient on a project the source lacks. */
  | "not_in_source";

export type WorksheetRow<M> = {
  project: string;
  /** The recipient (officer) whose worksheet this is; null for a source row nobody is on. */
  recipient: M | null;
  values: WorksheetValues;
  status: WorksheetRowStatus;
};

/**
 * The worksheets a launch would create, one row each: the source's rows in file order, then the
 * recipients the source doesn't have. Without a source, just the recipients, each blank. Projects
 * are compared by `projectKey`, so case and spacing don't matter.
 */
export function worksheetRows<M extends { project: string }>(
  source: PrefillRow[] | null,
  recipients: M[],
): WorksheetRow<M>[] {
  if (!source)
    return recipients.map((recipient) => ({
      project: recipient.project,
      recipient,
      values: {},
      status: "blank",
    }));
  const byProject = new Map(recipients.map((m) => [projectKey(m.project), m]));
  const inSource = new Set(source.map((r) => projectKey(r.project)));
  return [
    ...source.map((row): WorksheetRow<M> => {
      const recipient = byProject.get(projectKey(row.project)) ?? null;
      return {
        project: row.project,
        recipient,
        values: row.values,
        status: recipient ? "prefilled" : "no_recipient",
      };
    }),
    ...recipients
      .filter((m) => !inSource.has(projectKey(m.project)))
      .map((recipient): WorksheetRow<M> => ({
        project: recipient.project,
        recipient,
        values: {},
        status: "not_in_source",
      })),
  ];
}
