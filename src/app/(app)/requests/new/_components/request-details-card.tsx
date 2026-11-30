"use client";

import type { ReactNode } from "react";
import { Controller, type UseFormReturn } from "react-hook-form";

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
  LaunchFormOutput,
  LaunchFormValues,
} from "@/lib/schemas/requests";

import { ApprovalLevelsField } from "./approval-levels-field";
import { DeadlineField } from "./deadline-field";

/**
 * 2.1 — the request's details, the first card of the launch page: its template (chosen, or named
 * when it is new), then the exercise's name, description, deadline and approval levels. Each
 * field shows its error once the page is submitted.
 */
export function RequestDetailsCard({
  form,
  template,
  description,
  action,
}: {
  form: UseFormReturn<LaunchFormValues, unknown, LaunchFormOutput>;
  /** The template field: the saved template's picker, or a new template's name. */
  template: ReactNode;
  description?: ReactNode;
  /** In the card's header, beside the title (Import columns from Excel). */
  action?: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Request details</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent>
        <FieldGroup>
          {template}
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="exercise-name">Exercise name</FieldLabel>
                <Input
                  id="exercise-name"
                  {...field}
                  aria-invalid={fieldState.invalid}
                  aria-describedby={
                    fieldState.invalid ? "exercise-name-error" : undefined
                  }
                />
                <FieldDescription>
                  Defaulted to the template name. You can rename it.
                </FieldDescription>
                <FieldError
                  id="exercise-name-error"
                  errors={[fieldState.error]}
                />
              </Field>
            )}
          />
          <Controller
            name="description"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="description">
                  Description (optional)
                </FieldLabel>
                <Textarea
                  id="description"
                  {...field}
                  value={field.value ?? ""}
                  placeholder="What officers need to know about this exercise"
                  aria-invalid={fieldState.invalid}
                  aria-describedby={
                    fieldState.invalid ? "description-error" : undefined
                  }
                />
                <FieldError
                  id="description-error"
                  errors={[fieldState.error]}
                />
              </Field>
            )}
          />
          <Controller
            name="deadlineDate"
            control={form.control}
            render={({ field, fieldState }) => (
              <DeadlineField
                value={field.value}
                onChange={field.onChange}
                inputRef={field.ref}
                error={fieldState.error?.message}
              />
            )}
          />
          <ApprovalLevelsField form={form} />
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
