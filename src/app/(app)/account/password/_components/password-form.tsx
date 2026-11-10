"use client";

import { useActionState } from "react";

import { changePasswordAction } from "@/actions/auth";
import {
  fieldErrorOf,
  FormAlert,
  invalidProps,
  useFocusOnRefusal,
} from "@/components/auth/form-state";
import { PasswordFields } from "@/components/auth/password-fields";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

const FIELDS = ["current", "password", "confirm"] as const;

/** 7.1 — change your own password. */
export function PasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(
    changePasswordAction,
    undefined,
  );
  const alert = useFocusOnRefusal(state, FIELDS);
  const current = fieldErrorOf(state, "current");
  return (
    <form action={action} noValidate>
      {/* Lets password managers update the credential for the right account. */}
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
        <Field data-invalid={Boolean(current) || undefined}>
          <FieldLabel htmlFor="current">Current password</FieldLabel>
          <Input
            id="current"
            name="current"
            type="password"
            autoComplete="current-password"
            required
            {...invalidProps(state, "current")}
          />
          {current && <FieldError id="current-error">{current}</FieldError>}
        </Field>
        <PasswordFields state={state} />
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />}
          Change password
        </Button>
      </FieldGroup>
    </form>
  );
}
