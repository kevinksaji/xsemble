import "server-only";

import { requirePmo } from "@/lib/auth/dal";
import { listGroupsWithMembers } from "@/repositories/groups";

export async function listGroupsQuery() {
  await requirePmo();
  return listGroupsWithMembers();
}

export type { GroupMember, GroupWithMembers } from "@/repositories/groups";
