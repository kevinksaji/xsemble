"use client";

import { useActionState } from "react";

import { completeSetupAction } from "@/actions/auth";
import { FormAlert, useFocusOnRefusal } from "@/components/auth/form-state";
import { PasswordFields } from "@/components/auth/password-fields";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";

const FIELDS = ["password", "confirm"] as const;

/** 7.2 — set a first password from a one-time setup link. */
export function SetupForm({ token, email }: { token: string; email: string }) {
  const [state, action, pending] = useActionState(
    completeSetupAction,
    undefined,
  );
  const alert = useFocusOnRefusal(state, FIELDS);
  return (
    <form action={action} noValidate>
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
        <FormAlert state={state} fields={FIELDS} ref={alert} />
        <PasswordFields state={state} />
        <Button type="submit" disabled={pending} className="w-full">
          {pending && <Spinner />}
          Set password
        </Button>
      </FieldGroup>
    </form>
  );
}
