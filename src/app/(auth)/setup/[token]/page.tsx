import type { Metadata } from "next";
import Link from "next/link";

import { SetupForm } from "@/app/(auth)/setup/[token]/_components/setup-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSetupLinkQuery } from "@/data/auth";

export const metadata: Metadata = {
  title: "Set your password",
  referrer: "no-referrer",
};

export default async function SetupPage({
  params,
}: PageProps<"/setup/[token]">) {
  const { token } = await params;
  const link = await getSetupLinkQuery(token);
  if (!link)
    return (
      <Card>
        <CardHeader>
          <CardTitle>This link can&apos;t be used</CardTitle>
          <CardDescription>
            Setup links work once and expire after 72 hours. Ask your
            administrator for a new one.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/login"
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            Back to sign in
          </Link>
        </CardContent>
      </Card>
    );
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {link.purpose === "reset"
            ? "Reset your password"
            : "Set up your account"}
        </CardTitle>
        <CardDescription>
          {link.name} ·{" "}
          <span className="font-medium text-foreground">{link.email}</span>
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SetupForm token={token} email={link.email} />
      </CardContent>
    </Card>
  );
}
