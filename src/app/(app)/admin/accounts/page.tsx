import type { Metadata } from "next";

import { AccountsTable } from "@/app/(app)/admin/accounts/_components/accounts-table";
import { PageHeader } from "@/components/layout/page-header";
import { listAccountsQuery } from "@/data/accounts";
import { requireSuperAdmin } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Accounts" };

export default async function AccountsPage() {
  const admin = await requireSuperAdmin();
  const accounts = await listAccountsQuery();
  return (
    <>
      <PageHeader
        title="Accounts"
        description="Create, disable and reset accounts, and grant the PMO flag. New accounts and resets get a one-time setup link (72 hours) for you to pass on."
      />
      <AccountsTable accounts={accounts} selfId={admin.id} />
    </>
  );
}
