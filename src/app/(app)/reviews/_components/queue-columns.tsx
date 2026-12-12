"use client";

import { MessageSquareDotIcon } from "lucide-react";

import {
  type DataTableColumn,
  TwoLineCell,
} from "@/components/common/data-table";
import { ToneBadge } from "@/components/common/tone";
import { Badge } from "@/components/ui/badge";
import { ApprovalStepper } from "@/components/worksheet/approval-progress";
import type { QueueRow } from "@/data/worksheets";
import { formatDate } from "@/lib/domain/deadline";
import { stepperSteps } from "@/lib/domain/review";

import { queueStatus } from "./queue-rules";

/**
 * 4.1 — the columns of a request card's table: who, which project, how far through the chain, where
 * it is from the viewer's side and when it was sent. The request and its deadline are the card's.
 * The list is searched and filtered before it is split into cards, so no column sorts or filters.
 */

type Column = DataTableColumn<QueueRow>;

/** The officer, with a "New remark" tag while someone's remark is unread (3.5). */
const officerColumn: Column = {
  id: "officer",
  header: "Officer",
  cell: ({ row: { original: i } }) => (
    <span className="flex items-center gap-2 font-medium">
      {i.officerName}
      {i.unreadRemarks > 0 && (
        <Badge className="gap-1 bg-primary/15 text-primary">
          <MessageSquareDotIcon className="size-3" />
          New remark
        </Badge>
      )}
    </span>
  ),
};

const projectColumn: Column = {
  id: "project",
  header: "Project",
  cell: ({ row: { original: i } }) => (
    <TwoLineCell
      strong={false}
      title={i.project ?? "Not set yet"}
      detail={i.department}
    />
  ),
};

/** 4.5 — Submitted, then each level, the viewer's marked "(you)". */
const progressColumn: Column = {
  id: "progress",
  header: "Approval progress",
  cell: ({ row: { original: i } }) => (
    <ApprovalStepper
      steps={stepperSteps(
        i.review,
        i.approvalLevels,
        i.chain,
        i.lastSubmittedAt,
        i.myLevel,
      )}
    />
  ),
};

/** 4.1 — "Awaiting you", "With DD", "With officer", "Approved by all" … */
const statusColumn: Column = {
  id: "status",
  header: "Status",
  cell: ({ row: { original: i } }) => {
    const { label, tone } = queueStatus(i);
    return (
      <span className="inline-flex items-center gap-1">
        <ToneBadge tone={tone}>{label}</ToneBadge>
        {i.status === "in_review" && i.review.round > 1 && (
          <Badge variant="outline">Resubmitted</Badge>
        )}
      </span>
    );
  },
};

const submittedColumn: Column = {
  id: "submitted",
  header: "Submitted",
  cell: ({ row: { original: i } }) =>
    i.lastSubmittedAt ? formatDate(i.lastSubmittedAt) : "Not yet",
};

export const QUEUE_COLUMNS: Column[] = [
  officerColumn,
  projectColumn,
  progressColumn,
  statusColumn,
  submittedColumn,
];
