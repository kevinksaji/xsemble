"use client";

import { Controller, type UseFormReturn } from "react-hook-form";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Field,
  FieldDescription,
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

/** 2.1 — the exercise's name, description and deadline. */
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
          <Field>
            <FieldLabel htmlFor="exercise-name">Exercise name</FieldLabel>
            <Input id="exercise-name" {...form.register("name")} />
            <FieldDescription>
              Defaulted to the template name — feel free to rename.
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="description">
              Description (optional)
            </FieldLabel>
            <Textarea
              id="description"
              {...form.register("description")}
              placeholder="What officers need to know about this exercise"
            />
          </Field>
          <Controller
            name="deadlineDate"
            control={form.control}
            render={({ field }) => (
              <DeadlineField value={field.value} onChange={field.onChange} />
            )}
          />
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
