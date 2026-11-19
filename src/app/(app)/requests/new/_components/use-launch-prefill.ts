"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import type { GroupMember } from "@/data/groups";
import type { CopyPreview } from "@/data/requests";
import { mapValuesToFields } from "@/lib/domain/copy-rows";
import type { TemplateField } from "@/lib/domain/fields";
import { compareOfficers, mismatchProblems } from "@/lib/domain/officer";
import { checkPrefillRows, type PrefillRow } from "@/lib/domain/prefill-rows";

import { isRequestRef, type PrefillChoice } from "./prefill-source-card";

/** 2.7 — Excel rows read in the browser: nothing is stored until the request launches. */
export type ExcelPrefill = {
  fileName: string;
  rows: PrefillRow[];
  /** Read by "Import columns from Excel" together with a new template's columns. */
  importedWithColumns?: boolean;
};

/**
 * 2.7 / 2.10 — the launch page's pre-fill: what the new worksheets start with (blank, an Excel
 * file's rows, or an earlier request on the saved template or the one being copied), and whether
 * the ticked recipients are exactly its officers (the PMC column).
 *
 * The pre-fill never chooses the group or ticks anyone: the recipients are the PMO's alone, and
 * a pre-fill that does not match them blocks the launch. The Excel rows live in this hook; an
 * earlier request is prepared by the server per template, so the URL (`copyFrom`) holds that
 * choice.
 */
export function useLaunchPrefill({
  fields,
  copyPreview,
  members,
}: {
  /** The template's fields now (a template being designed can change them after a file is read). */
  fields: TemplateField[];
  copyPreview: CopyPreview;
  /** The ticked recipients. */
  members: GroupMember[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [excelChosen, setExcelChosen] = useState(false);
  // Kept while another choice is made, so switching back to the file needs no new upload.
  const [excel, setExcelState] = useState<ExcelPrefill | null>(null);

  const choice: PrefillChoice = excelChosen
    ? "excel"
    : (copyPreview?.ref ?? "none");
  const copySource = copyPreview?.ref === choice ? copyPreview : null;
  const file = choice === "excel" ? excel : null;

  // An earlier request's values are read onto the template as it is now, by field name.
  const copyRows = useMemo(
    () =>
      copySource?.rows.map((r) => ({
        officer: r.officer,
        values: mapValuesToFields(r.values, copySource.fields, fields),
      })) ?? null,
    [copySource, fields],
  );
  /** The chosen source's rows, one per officer (null: blank worksheets). */
  const rows: PrefillRow[] | null = file?.rows ?? copyRows;
  const sourceName = file?.fileName ?? copySource?.name ?? "";

  const problems = [
    ...(choice === "excel" && !excel
      ? ["Upload the Excel file to pre-fill from, or choose blank worksheets"]
      : []),
    // The file was checked when it was read; the template may have changed since.
    ...(file
      ? checkPrefillRows(fields, file.rows).map((p) => `${file.fileName}: ${p}`)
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

  const setCopyFrom = (ref: string | null) => {
    if ((copyPreview?.ref ?? null) === ref) return;
    const qs = new URLSearchParams(searchParams.toString());
    if (ref) qs.set("copyFrom", ref);
    else qs.delete("copyFrom");
    router.replace(`${pathname}?${qs}`, { scroll: false });
  };

  /** Uses these Excel rows as the pre-fill; an earlier request is let go. */
  const setExcel = (next: ExcelPrefill) => {
    setExcelState(next);
    setExcelChosen(true);
    setCopyFrom(null);
  };

  const choose = (next: PrefillChoice) => {
    setExcelChosen(next === "excel");
    setCopyFrom(isRequestRef(next) ? next : null);
  };

  return {
    choice,
    choose,
    setExcel,
    /** The Excel file read so far, chosen or not. */
    excel,
    rows,
    problems,
    /** What the launch sends: the Excel rows or the earlier request, never both. */
    prefill: file
      ? ({ kind: "excel", fileName: file.fileName, rows: file.rows } as const)
      : copySource
        ? ({ kind: "request", requestId: copySource.id } as const)
        : null,
  };
}
