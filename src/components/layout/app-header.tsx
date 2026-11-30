import { navCountsQuery } from "@/data/worksheets";
import type { CurrentUser } from "@/lib/auth/dal";
import { navItemsFor, roleLabelsFor } from "@/lib/auth/nav";

import { AppNav } from "./app-nav";
import { Brand } from "./brand";
import { UserMenu } from "./user-menu";

/**
 * Roles come from identity (7.1): PMO flag → PMO screens; assignments → Officer / Approver
 * screens. Badges are the Phase 1 in-app notifications.
 */
export async function AppHeader({ user }: { user: CurrentUser }) {
  const counts = await navCountsQuery();
  const items = navItemsFor(user, counts);
  const roles = roleLabelsFor(user, counts);

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Brand />
        <div className="min-w-0 flex-1">
          <AppNav items={items} />
        </div>
        <UserMenu name={user.name} roles={roles} />
      </div>
    </header>
  );
}
