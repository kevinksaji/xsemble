"use client";

import { useActionState } from "react";

import { loginAction } from "@/actions/auth";
import {
  fieldErrorOf,
  FormAlert,
  invalidProps,
  useFocusOnRefusal,
} from "@/components/auth/form-state";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

const FIELDS = ["email", "password"] as const;

/** 7.1 — sign in with email and password. A refused sign-in keeps the email, never the password. */
export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, undefined);
  const alert = useFocusOnRefusal(state, FIELDS);
  const email = fieldErrorOf(state, "email");
  const password = fieldErrorOf(state, "password");
  return (
    <form action={action} noValidate>
      <FieldGroup>
        <FormAlert state={state} fields={FIELDS} ref={alert} />
        <Field data-invalid={Boolean(email) || undefined}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            autoFocus
            required
            defaultValue={state?.values?.email}
            {...invalidProps(state, "email")}
          />
          {email && <FieldError id="email-error">{email}</FieldError>}
        </Field>
        <Field data-invalid={Boolean(password) || undefined}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            {...invalidProps(state, "password")}
          />
          {password && <FieldError id="password-error">{password}</FieldError>}
        </Field>
        <Button type="submit" disabled={pending} className="w-full">
          {pending && <Spinner />}
          Sign in
        </Button>
      </FieldGroup>
    </form>
  );
}
