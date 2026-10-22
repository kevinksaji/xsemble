"use client";

import { useActionState } from "react";

import { completeSetupAction } from "@/actions/auth";
import { PasswordFields } from "@/components/auth/password-fields";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";

export function SetupForm({ token, email }: { token: string; email: string }) {
  const [state, action, pending] = useActionState(
    completeSetupAction,
    undefined,
  );
  return (
    <form action={action}>
      <input type="hidden" name="token" value={token} />
      {/* Lets password managers save the credential against the right account. */}
      <input
        type="text"
        name="email"
        value={email}
        autoComplete="username"
        readOnly
        hidden
      />
      <FieldGroup>
        {state?.error && (
          <Alert variant="destructive">
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        )}
        <PasswordFields errors={state?.fieldErrors} />
        <Button type="submit" disabled={pending} className="w-full">
          {pending && <Spinner />}
          Set password
        </Button>
      </FieldGroup>
    </form>
  );
}
