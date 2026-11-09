"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import type { GroupMember, GroupWithMembers } from "@/data/groups";
import type { CopyPreview, CopySource } from "@/data/requests";
import { mapValuesToFields } from "@/lib/domain/copy-rows";
import type { TemplateField } from "@/lib/domain/fields";
import { compareOfficers, mismatchProblems } from "@/lib/domain/officer";
import { checkPrefillRows, type PrefillRow } from "@/lib/domain/prefill-rows";

import { isRequestRef, type PrefillChoice } from "./prefill-source-card";

/** 2.7 — Excel rows read in the browser: nothing is stored until the request launches. */
export type ExcelPrefill = { fileName: string; rows: PrefillRow[] };

/**
 * 2.7 / 2.10 — the launch page's pre-fill: which source is chosen (none, Excel rows, or an earlier
 * request on the saved template or the one being copied), what it has, and whether the selected recipients are exactly its
 * officers (the PMC column). The Excel rows live in this hook; an earlier request is prepared by the server per
 * template, so the URL (`copyFrom`) holds that choice.
 */
export function useLaunchPrefill({
  fields,
  copySources,
  copyPreview,
  groups,
  group,
  members,
  onSelect,
}: {
  /** The template's fields now (a template being designed can change them after a file is read). */
  fields: TemplateField[];
  /** Earlier requests to pre-fill from: those on the saved template, or on the one being copied. */
  copySources: CopySource[];
  copyPreview: CopyPreview;
  groups: GroupWithMembers[];
  /** The chosen group, and the members of it who are ticked. */
  group: GroupWithMembers | null;
  members: GroupMember[];
  /** Choose a group and tick the members who are `officers` (by name). */
  onSelect: (group: GroupWithMembers, officers: string[]) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [excel, setExcelState] = useState<ExcelPrefill | null>(null);

  const choice: PrefillChoice = excel ? "excel" : (copyPreview?.ref ?? "none");
  const copySource = copyPreview?.ref === choice ? copyPreview : null;

  /** The chosen source's rows, one per officer (null: no pre-fill) and what to call it. */
  // An earlier request's values are read onto the template as it is now, by field name.
  const copyRows = useMemo(
    () =>
      copySource?.rows.map((r) => ({
        officer: r.officer,
        values: mapValuesToFields(r.values, copySource.fields, fields),
      })) ?? null,
    [copySource, fields],
  );
  const rows: PrefillRow[] | null = excel?.rows ?? copyRows;
  const sourceName = excel?.fileName ?? copySource?.name ?? "";

  const problems = [
    // The file was checked when it was read; the template may have changed since.
    ...(excel
      ? checkPrefillRows(fields, excel.rows).map(
          (p) => `${excel.fileName}: ${p}`,
        )
      : []),
    ...(rows && members.length > 0
      ? mismatchProblems(
          sourceName,
          compareOfficers(
            rows.map((r) => r.officer),
            members.map((m) => m.name),
          ),
        )
      : []),
  ];

  /** The officers of a choice, without waiting for the server to load its preview. */
  const officersOf = (next: PrefillChoice): string[] | null =>
    next === "excel"
      ? (excel?.rows.map((r) => r.officer) ?? null)
      : (copySources.find((s) => s.ref === next)?.officers ?? null);

  const setCopyFrom = (ref: string | null) => {
    const qs = new URLSearchParams(searchParams.toString());
    if (ref) qs.set("copyFrom", ref);
    else qs.delete("copyFrom");
    router.replace(`${pathname}?${qs}`, { scroll: false });
  };

  /** Ticks the members who are `officers`, in an earlier request's own group if it still exists. */
  const selectFor = (officers: string[] | null, groupId?: string | null) => {
    const target = groups.find((g) => g.id === groupId) ?? group;
    if (officers && target) onSelect(target, officers);
  };

  /** Uses these Excel rows (or none) as the pre-fill; an earlier request is let go. */
  const setExcel = (next: ExcelPrefill | null) => {
    setExcelState(next);
    if (copyPreview) setCopyFrom(null);
    selectFor(next?.rows.map((r) => r.officer) ?? null);
  };

  const choose = (next: PrefillChoice) => {
    if (next === "excel") return;
    setExcelState(null);
    setCopyFrom(isRequestRef(next) ? next : null);
    selectFor(
      officersOf(next),
      copySources.find((s) => s.ref === next)?.groupId,
    );
  };

  return {
    choice,
    choose,
    setExcel,
    excel,
    rows,
    problems,
    officersOf,
    /** What the launch sends: the Excel rows or the earlier request, never both. */
    prefill: excel
      ? ({ kind: "excel", ...excel } as const)
      : copySource
        ? ({ kind: "request", requestId: copySource.id } as const)
        : null,
  };
}
