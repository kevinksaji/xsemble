import type { Metadata } from "next";

import { PasswordForm } from "@/app/(app)/account/password/_components/password-form";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Change password" };

export default async function PasswordPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <PageHeader
        title="Change password"
        description={`Signed in as ${user.email}`}
      />
      <Card>
        <CardContent>
          <PasswordForm email={user.email} />
        </CardContent>
      </Card>
    </div>
  );
}
