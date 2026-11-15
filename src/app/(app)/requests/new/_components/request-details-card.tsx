"use client";

import { Controller, type UseFormReturn } from "react-hook-form";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

import { DeadlineField } from "./deadline-field";

/** 2.1 — the exercise's name, description and deadline, each with its error once step one is submitted. */
export function RequestDetailsCard({
  form,
}: {
  form: UseFormReturn<LaunchFormValues, unknown, LaunchFormOutput>;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Request details</CardTitle>
      </CardHeader>
      <CardContent>
        <FieldGroup>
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
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
