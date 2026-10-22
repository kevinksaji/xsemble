import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy";

export function PasswordFields({
  errors,
}: {
  errors?: Record<string, string>;
}) {
  return (
    <>
      <Field data-invalid={Boolean(errors?.password) || undefined}>
        <FieldLabel htmlFor="password">New password</FieldLabel>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
          aria-invalid={Boolean(errors?.password) || undefined}
        />
        <FieldDescription>
          At least {MIN_PASSWORD_LENGTH} characters. A short sentence works
          well.
        </FieldDescription>
        {errors?.password && <FieldError>{errors.password}</FieldError>}
      </Field>
      <Field data-invalid={Boolean(errors?.confirm) || undefined}>
        <FieldLabel htmlFor="confirm">Confirm new password</FieldLabel>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          aria-invalid={Boolean(errors?.confirm) || undefined}
        />
        {errors?.confirm && <FieldError>{errors.confirm}</FieldError>}
      </Field>
    </>
  );
}
