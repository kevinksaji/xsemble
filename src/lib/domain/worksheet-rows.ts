import { nameKey } from "./officer";
import type { PrefillRow } from "./prefill-rows";
import type { WorksheetValues } from "./worksheet";

/**
 * Where a worksheet stands against the pre-fill source (2.7, 2.10): the launch needs the
 * recipients to be exactly the source's officers.
 */
export type WorksheetRowStatus =
  /** A recipient's worksheet, and there is no pre-fill source. */
  | "blank"
  /** A recipient the source has a row for: starts with the source's values. */
  | "prefilled"
  /** A source row for someone who isn't a selected recipient. */
  | "no_recipient"
  /** A recipient the source has no row for. */
  | "not_in_source"
  /** A source row, before any recipients are chosen. */
  | "source";

export type WorksheetRow<M> = {
  /** The officer (PMC): the recipient's name, or the source row's for a row nobody is on. */
  officer: string;
  /** The recipient whose worksheet this is; null for a source row that matches no one. */
  recipient: M | null;
  values: WorksheetValues;
  status: WorksheetRowStatus;
};

/**
 * The worksheets a launch would create, one row each: the source's rows in file order, then the
 * recipients the source doesn't have. Without a source, just the recipients, each blank. Before
 * recipients are chosen (`null`), the source's rows on their own. Officers are compared by
 * `nameKey`, so case and spacing don't matter.
 */
export function worksheetRows<M extends { name: string }>(
  source: PrefillRow[] | null,
  recipients: M[] | null,
): WorksheetRow<M>[] {
  if (!recipients)
    return (source ?? []).map((row) => ({
      officer: row.officer,
      recipient: null,
      values: row.values,
      status: "source",
    }));
  if (!source)
    return recipients.map((recipient) => ({
      officer: recipient.name,
      recipient,
      values: {},
      status: "blank",
    }));
  const byName = new Map(recipients.map((m) => [nameKey(m.name), m]));
  const inSource = new Set(source.map((r) => nameKey(r.officer)));
  return [
    ...source.map((row): WorksheetRow<M> => {
      const recipient = byName.get(nameKey(row.officer)) ?? null;
      return {
        officer: recipient?.name ?? row.officer,
        recipient,
        values: row.values,
        status: recipient ? "prefilled" : "no_recipient",
      };
    }),
    ...recipients
      .filter((m) => !inSource.has(nameKey(m.name)))
      .map((recipient): WorksheetRow<M> => ({
        officer: recipient.name,
        recipient,
        values: {},
        status: "not_in_source",
      })),
  ];
}
