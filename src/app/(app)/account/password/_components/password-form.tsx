"use client";

import { useActionState } from "react";

import { changePasswordAction } from "@/actions/auth";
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

export function PasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(
    changePasswordAction,
    undefined,
  );
  const errors = state?.fieldErrors;
  return (
    <form action={action}>
      <input
        type="text"
        name="email"
        value={email}
        autoComplete="username"
        readOnly
        hidden
      />
      <FieldGroup>
        <Field data-invalid={Boolean(errors?.current) || undefined}>
          <FieldLabel htmlFor="current">Current password</FieldLabel>
          <Input
            id="current"
            name="current"
            type="password"
            autoComplete="current-password"
            required
          />
          {errors?.current && <FieldError>{errors.current}</FieldError>}
        </Field>
        <PasswordFields errors={errors} />
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />}
          Change password
        </Button>
      </FieldGroup>
    </form>
  );
}
