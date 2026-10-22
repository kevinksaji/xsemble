"use client";

import {
  DataTable,
  type DataTableColumn,
  TwoLineCell,
} from "@/components/common/data-table";
import type { GroupMember } from "@/data/groups";

const columns: DataTableColumn<GroupMember>[] = [
  {
    id: "officer",
    header: "Officer",
    cell: ({ row: { original: m } }) => (
      <TwoLineCell title={m.name} detail={m.department} />
    ),
  },
  { id: "project", accessorKey: "project", header: "Project" },
  { id: "approver", accessorKey: "approverName", header: "Approving Officer" },
];

export function GroupMembersTable({ members }: { members: GroupMember[] }) {
  return (
    <DataTable
      columns={columns}
      data={members}
      getRowId={(m) => m.id}
      noun="members"
      emptyMessage="No members."
    />
  );
}
