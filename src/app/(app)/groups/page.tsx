import type { Metadata } from "next";

import { NewGroupButton } from "@/app/(app)/groups/_components/new-group-button";
import { PageHeader } from "@/components/layout/page-header";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { listGroupsQuery } from "@/data/groups";
import { requirePmo } from "@/lib/auth/dal";

import { GroupActions } from "./_components/group-actions";
import { GroupMembersTable } from "./_components/group-members-table";

export const metadata: Metadata = { title: "Groups" };

export default async function GroupsPage() {
  await requirePmo();
  const groups = await listGroupsQuery();
  return (
    <>
      <PageHeader
        title="Groups"
        description="Reusable sets of officers (PMCs). Each officer chooses their project and Approving Officer on their worksheet."
        actions={<NewGroupButton />}
      />
      {groups.length === 0 && (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyTitle>No groups yet</EmptyTitle>
            <EmptyDescription>
              Create one here or while launching a request.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.id}>
            <CardHeader>
              <CardTitle>{g.name}</CardTitle>
              <CardDescription>
                {g.members.length} member{g.members.length === 1 ? "" : "s"}
                {g.description && ` · ${g.description}`}
              </CardDescription>
              <CardAction>
                <GroupActions group={g} />
              </CardAction>
            </CardHeader>
            <CardContent>
              <GroupMembersTable members={g.members} />
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
