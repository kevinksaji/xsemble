"use client";

import { ArrowLeftIcon, RocketIcon } from "lucide-react";
import type { ReactNode } from "react";

import { ErrorSummary } from "@/components/common/error-summary";
import { GroupMemberPicker } from "@/components/groups/group-member-picker";
import { ActionBar } from "@/components/layout/action-bar";
import { Button } from "@/components/ui/button";
import type { GroupMember, GroupWithMembers } from "@/data/groups";
import type { CopySource } from "@/data/requests";
import type { TemplateField } from "@/lib/domain/fields";
import type { WorksheetRow } from "@/lib/domain/worksheet-rows";

import { type PrefillChoice, PrefillSourceCard } from "./prefill-source-card";
import { WorksheetsTable } from "./worksheets-table";

/**
 * 2.1 / 2.3 / 2.7 / 2.10 — step two: who receives the request, what their worksheets start with,
 * and the worksheets themselves. Launch stays disabled until the recipients and the pre-fill
 * source are on exactly the same projects.
 */
export function RecipientsPrefillStep({
  fields,
  groups,
  groupId,
  memberIds,
  onGroupChange,
  onSelectedChange,
  onGroupCreated,
  choice,
  onChoose,
  excelFileName,
  copySources,
  upload,
  rows,
  problems,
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
  choice: PrefillChoice;
  onChoose: (choice: PrefillChoice) => void;
  excelFileName: string | null;
  copySources: CopySource[];
  upload: ReactNode;
  rows: WorksheetRow<GroupMember>[];
  problems: string[];
  onBack: () => void;
  onLaunch: () => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      <GroupMemberPicker
        groups={groups}
        groupId={groupId}
        onGroupChange={onGroupChange}
        selected={new Set(memberIds)}
        onSelectedChange={onSelectedChange}
        onGroupCreated={onGroupCreated}
      />

      <PrefillSourceCard
        choice={choice}
        onChoose={onChoose}
        excelFileName={excelFileName}
        copySources={copySources}
        upload={upload}
      />

      <ErrorSummary
        variant="default"
        title="Before you launch"
        problems={problems}
      />

      <WorksheetsTable fields={fields} rows={rows} />

      <ActionBar>
        <Button variant="outline" onClick={onBack}>
          <ArrowLeftIcon />
          Back
        </Button>
        <Button disabled={problems.length > 0} onClick={onLaunch}>
          <RocketIcon />
          Launch request
        </Button>
      </ActionBar>
    </div>
  );
}
