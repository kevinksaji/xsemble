"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { createAccountAction, type SetupLink } from "@/actions/accounts";
import { FormErrors } from "@/components/common/form-errors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { useServerAction } from "@/hooks/use-server-action";
import { setServerErrors } from "@/lib/forms";
import {
  accountFormSchema,
  type AccountFormValues,
} from "@/lib/schemas/accounts";

export type AccountDraft = AccountFormValues;

/**
 * 7.2 — create or activate an account (shadcn Field + React Hook Form + Zod).
 * The person sets their own password from the one-time link returned on success.
 */
export function AccountDialog({
  initial,
  onClose,
  onCreated,
}: {
  initial: AccountDraft;
  onClose: () => void;
  onCreated: (link: SetupLink) => void;
}) {
  const form = useForm<AccountFormValues>({
    resolver: zodResolver(accountFormSchema),
    defaultValues: initial,
  });
  const isNew = initial.personId === null;
  const { pending, run } = useServerAction();

  const onSubmit = form.handleSubmit((values) =>
    run(() => createAccountAction(values), {
      onSuccess: onCreated,
      inline: true,
      onError: (f) => setServerErrors(form.setError, f),
    }),
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={onSubmit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>
              {isNew ? "New account" : `Activate ${initial.name}`}
            </DialogTitle>
            <DialogDescription>
              The person signs in with their email and sets their own password
              from a one-time link. No password is generated or shared.
            </DialogDescription>
          </DialogHeader>
          <FormErrors errors={form.formState.errors} />
          <FieldGroup>
            {isNew && (
              <>
                <Controller
                  name="name"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={field.name}>Full name</FieldLabel>
                      <Input
                        {...field}
                        id={field.name}
                        aria-invalid={fieldState.invalid}
                      />
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
                <Controller
                  name="email"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={field.name}>Email</FieldLabel>
                      <Input
                        {...field}
                        id={field.name}
                        type="email"
                        aria-invalid={fieldState.invalid}
                      />
                      <FieldDescription>
                        This is how they sign in.
                      </FieldDescription>
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
                <Controller
                  name="department"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={field.name}>
                        Department (optional)
                      </FieldLabel>
                      <Input
                        {...field}
                        id={field.name}
                        aria-invalid={fieldState.invalid}
                      />
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
              </>
            )}
            <Controller
              name="isPmo"
              control={form.control}
              render={({ field }) => (
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldLabel htmlFor={field.name}>PMO</FieldLabel>
                    <FieldDescription>
                      Can create templates, launch requests and download
                      results.
                    </FieldDescription>
                  </FieldContent>
                  <Switch
                    id={field.name}
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                </Field>
              )}
            />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Spinner />}
              Create &amp; get setup link
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
