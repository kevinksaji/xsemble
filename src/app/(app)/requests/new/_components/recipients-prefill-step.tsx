"use client";

import { ArrowLeftIcon, RocketIcon } from "lucide-react";

import { ErrorSummary } from "@/components/common/error-summary";
import { GroupMemberPicker } from "@/components/groups/group-member-picker";
import { ActionBar } from "@/components/layout/action-bar";
import { Button } from "@/components/ui/button";
import type { GroupMember, GroupWithMembers } from "@/data/groups";
import type { CopySource } from "@/data/requests";
import type { TemplateField } from "@/lib/domain/fields";
import type { WorksheetRow } from "@/lib/domain/worksheet-rows";
import type { Problem } from "@/lib/forms";

import { type PrefillChoice, PrefillSourceCard } from "./prefill-source-card";
import type { ExcelPrefill } from "./use-launch-prefill";
import { WorksheetsTable } from "./worksheets-table";

/**
 * 2.1 / 2.3 / 2.7 / 2.10 — step two: who receives the request (the PMO's choice alone), what
 * their worksheets start with, and the worksheets themselves. Checked when the PMO clicks Launch
 * request: its problems are listed at the top of this step and shown where they arise (SGDS). The
 * ticked recipients must be exactly the pre-fill source's officers.
 */
export function RecipientsPrefillStep({
  fields,
  groups,
  groupId,
  memberIds,
  onGroupChange,
  onSelectedChange,
  onGroupCreated,
  onGroupUpdated,
  choice,
  onChoose,
  excel,
  onExcelLoaded,
  copySources,
  rows,
  problems,
  focusKey,
  groupError,
  membersError,
  prefillErrors,
  onBack,
  onLaunch,
}: {
  fields: TemplateField[];
  groups: GroupWithMembers[];
  groupId: string;
  memberIds: string[];
  onGroupChange: (groupId: string) => void;
  onSelectedChange: (memberIds: Set<string>) => void;
  onGroupCreated: (group: GroupWithMembers) => void;
  onGroupUpdated: (group: GroupWithMembers) => void;
  choice: PrefillChoice;
  onChoose: (choice: PrefillChoice) => void;
  excel: ExcelPrefill | null;
  onExcelLoaded: (excel: ExcelPrefill) => void;
  copySources: CopySource[];
  rows: WorksheetRow<GroupMember>[];
  problems: Problem[];
  /** Counts Launch request clicks: each refused one moves focus to the summary. */
  focusKey: number;
  groupError?: string;
  membersError?: string;
  prefillErrors: string[];
  onBack: () => void;
  onLaunch: () => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      <ErrorSummary
        title="Fix these before you launch"
        problems={problems}
        focusKey={focusKey}
      />

      <GroupMemberPicker
        groups={groups}
        groupId={groupId}
        onGroupChange={onGroupChange}
        selected={new Set(memberIds)}
        onSelectedChange={onSelectedChange}
        onGroupCreated={onGroupCreated}
        onGroupUpdated={onGroupUpdated}
        groupError={groupError}
        membersError={membersError}
      />

      <PrefillSourceCard
        fields={fields}
        choice={choice}
        onChoose={onChoose}
        excel={excel}
        onExcelLoaded={onExcelLoaded}
        copySources={copySources}
        errors={prefillErrors}
      />

      <WorksheetsTable fields={fields} rows={rows} />

      <ActionBar>
        <Button variant="outline" onClick={onBack}>
          <ArrowLeftIcon />
          Back
        </Button>
        <Button onClick={onLaunch}>
          <RocketIcon />
          Launch request
        </Button>
      </ActionBar>
    </div>
  );
}
