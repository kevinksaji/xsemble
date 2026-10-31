"use client";

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import {
  type Control,
  Controller,
  useFieldArray,
  useWatch,
} from "react-hook-form";

import { ItemList } from "@/components/common/item-list";
import { FieldTypeSelect } from "@/components/templates/field-type-select";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemSeparator,
} from "@/components/ui/item";
import { blankField, parseOptionsInput } from "@/lib/domain/fields";
import type {
  TemplateFormOutput,
  TemplateFormValues,
} from "@/lib/schemas/templates";

/** Dropdown values are edited as "A, B, C"; parsed on blur so typing a comma isn't swallowed. */
export function OptionsInput({
  value,
  onChange,
  label,
  invalid,
  disabled,
}: {
  value: string[];
  onChange: (options: string[]) => void;
  label: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState(value.join(", "));
  return (
    <Input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const options = parseOptionsInput(draft);
        onChange(options);
        setDraft(options.join(", "));
      }}
      placeholder="Dropdown values: A, B, C"
      aria-label={label}
      aria-invalid={invalid || undefined}
      disabled={disabled}
    />
  );
}

/** 1.2 / 1.3 — per-field name, type, required flag and dropdown values; reorder and remove. */
export function ColumnSettings({
  control,
}: {
  control: Control<TemplateFormValues, unknown, TemplateFormOutput>;
}) {
  // `keyName` keeps React's row key apart from the field's own persisted `id`.
  const { fields, append, remove, move } = useFieldArray({
    control,
    name: "fields",
    keyName: "key",
  });
  const values = useWatch({ control, name: "fields" });

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Configure column types, required fields and dropdown values. These
        settings apply to officer worksheets.
      </p>
      <ItemList>
        {fields.map((row, index) => {
          const current = values[index] ?? row;
          const label = current.name.trim() || `column ${index + 1}`;
          return (
            <div key={row.key}>
              {index > 0 && <ItemSeparator />}
              <Item>
                <ItemMedia>
                  <ButtonGroup orientation="vertical">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Move up"
                      disabled={index === 0}
                      onClick={() => move(index, index - 1)}
                    >
                      <ArrowUpIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Move down"
                      disabled={index === fields.length - 1}
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowDownIcon />
                    </Button>
                  </ButtonGroup>
                </ItemMedia>
                <ItemContent className="grid items-center gap-2 md:grid-cols-[minmax(0,2fr)_10rem_auto_minmax(0,2fr)]">
                  <Controller
                    name={`fields.${index}.name`}
                    control={control}
                    render={({ field, fieldState }) => (
                      <Input
                        {...field}
                        placeholder={`Column ${index + 1} name`}
                        aria-label={`Column ${index + 1} name`}
                        aria-invalid={fieldState.invalid}
                      />
                    )}
                  />
                  <Controller
                    name={`fields.${index}.type`}
                    control={control}
                    render={({ field }) => (
                      <FieldTypeSelect
                        value={field.value}
                        onChange={field.onChange}
                      />
                    )}
                  />
                  <Controller
                    name={`fields.${index}.required`}
                    control={control}
                    render={({ field }) => (
                      <Field orientation="horizontal" className="w-auto">
                        <Checkbox
                          id={`required-${current.id}`}
                          checked={field.value}
                          onCheckedChange={(c) => field.onChange(c === true)}
                        />
                        <FieldLabel
                          htmlFor={`required-${current.id}`}
                          className="font-normal"
                        >
                          Required
                        </FieldLabel>
                      </Field>
                    )}
                  />
                  {current.type === "dropdown" ? (
                    <Controller
                      name={`fields.${index}.options`}
                      control={control}
                      render={({ field, fieldState }) => (
                        <OptionsInput
                          value={field.value}
                          onChange={field.onChange}
                          label={`Dropdown values for ${label}`}
                          invalid={fieldState.invalid}
                        />
                      )}
                    />
                  ) : (
                    <ItemDescription className="hidden text-xs md:block">
                      {current.type === "file" ? "Up to 10 MB per file" : ""}
                    </ItemDescription>
                  )}
                </ItemContent>
                <ItemActions>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${label}`}
                    disabled={fields.length === 1}
                    onClick={() => remove(index)}
                  >
                    <XIcon />
                  </Button>
                </ItemActions>
              </Item>
            </div>
          );
        })}
      </ItemList>
      <div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => append(blankField())}
        >
          <PlusIcon />
          Add column
        </Button>
      </div>
    </div>
  );
}
