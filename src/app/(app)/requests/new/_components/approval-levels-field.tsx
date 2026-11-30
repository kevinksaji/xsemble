"use client";

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from "lucide-react";
import { Controller, useFieldArray, type UseFormReturn } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MAX_APPROVAL_LEVELS } from "@/lib/domain/approval-levels";
import type {
  LaunchFormOutput,
  LaunchFormValues,
} from "@/lib/schemas/requests";

/**
 * 2.1 — the request's approval levels, in order: who approves each worksheet before it reaches
 * the PMO (Head, DD, Director by default). The PMO renames, adds, reorders or removes them;
 * each officer then picks one approver per level (3.4).
 */
export function ApprovalLevelsField({
  form,
}: {
  form: UseFormReturn<LaunchFormValues, unknown, LaunchFormOutput>;
}) {
  const { fields, append, remove, move } = useFieldArray({
    control: form.control,
    name: "approvalLevels",
  });
  const listError =
    form.formState.errors.approvalLevels?.root?.message ??
    form.formState.errors.approvalLevels?.message;

  return (
    <FieldSet>
      <FieldLegend variant="label">Approval levels</FieldLegend>
      <FieldDescription>
        Each worksheet is approved at every level in turn, then goes to you.
        Officers choose who approves at each level.
      </FieldDescription>
      <ol className="flex flex-col gap-2">
        {fields.map((row, index) => (
          <li key={row.id}>
            <Controller
              name={`approvalLevels.${index}.name`}
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <div className="flex items-center gap-2">
                    <span className="w-6 text-sm text-muted-foreground tabular-nums">
                      {index + 1}.
                    </span>
                    <Input
                      {...field}
                      aria-label={`Level ${index + 1} name`}
                      aria-invalid={fieldState.invalid}
                      aria-describedby={
                        fieldState.invalid
                          ? `approval-level-${index}-error`
                          : undefined
                      }
                      placeholder="For example, Head"
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Move level ${index + 1} up`}
                      disabled={index === 0}
                      onClick={() => move(index, index - 1)}
                    >
                      <ArrowUpIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Move level ${index + 1} down`}
                      disabled={index === fields.length - 1}
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowDownIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove level ${index + 1}`}
                      onClick={() => remove(index)}
                    >
                      <XIcon />
                    </Button>
                  </div>
                  <FieldError
                    id={`approval-level-${index}-error`}
                    errors={[fieldState.error]}
                  />
                </Field>
              )}
            />
          </li>
        ))}
      </ol>
      {listError && <FieldError>{listError}</FieldError>}
      {fields.length < MAX_APPROVAL_LEVELS && (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => append({ name: "" })}
        >
          <PlusIcon />
          Add level
        </Button>
      )}
    </FieldSet>
  );
}
