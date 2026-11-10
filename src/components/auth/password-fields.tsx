"use client";

import { fieldErrorOf, invalidProps } from "@/components/auth/form-state";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy";
import type { FormState } from "@/lib/errors/result";

/** New password and its confirmation, for the setup link and change password forms. */
export function PasswordFields({ state }: { state: FormState }) {
  const password = fieldErrorOf(state, "password");
  const confirm = fieldErrorOf(state, "confirm");
  const passwordProps = invalidProps(state, "password");
  return (
    <>
      <Field data-invalid={Boolean(password) || undefined}>
        <FieldLabel htmlFor="password">New password</FieldLabel>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          {...passwordProps}
          aria-describedby={[
            "password-description",
            passwordProps["aria-describedby"],
          ]
            .filter(Boolean)
            .join(" ")}
        />
        <FieldDescription id="password-description">
          At least {MIN_PASSWORD_LENGTH} characters. A short sentence works
          well.
        </FieldDescription>
        {password && <FieldError id="password-error">{password}</FieldError>}
      </Field>
      <Field data-invalid={Boolean(confirm) || undefined}>
        <FieldLabel htmlFor="confirm">Confirm new password</FieldLabel>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          {...invalidProps(state, "confirm")}
        />
        {confirm && <FieldError id="confirm-error">{confirm}</FieldError>}
      </Field>
    </>
  );
}
