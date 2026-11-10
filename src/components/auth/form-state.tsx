"use client";

import { CircleAlertIcon } from "lucide-react";
import { type RefObject, useEffect, useRef } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { referenceText } from "@/lib/errors/present";
import type { FormState } from "@/lib/errors/result";

/** The message for one field of a refused native form, if it has one. */
export function fieldErrorOf(
  state: FormState,
  name: string,
): string | undefined {
  return state?.fieldErrors?.[name]?.join(" ");
}

/** Props that mark an input invalid and link it to its `FieldError` (`<name>-error`). */
export function invalidProps(state: FormState, name: string) {
  const invalid = fieldErrorOf(state, name) !== undefined;
  return {
    "aria-invalid": invalid || undefined,
    "aria-describedby": invalid ? `${name}-error` : undefined,
  };
}

/**
 * After each refused submit, moves focus to the first field with an error, or else to the
 * form's alert (DSS WU-10), so keyboard and screen-reader users land on what to fix. Inputs are
 * found by id, which these forms set to the field's name. Returns the ref for `FormAlert`.
 */
export function useFocusOnRefusal(
  state: FormState,
  fields: readonly string[],
): RefObject<HTMLDivElement | null> {
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!state) return;
    const first = fields.find((f) => fieldErrorOf(state, f) !== undefined);
    if (first) document.getElementById(first)?.focus();
    else alert.current?.focus();
    // Runs once per submit: each refusal is a new state object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return alert;
}

/**
 * The refusal that is not about one field (wrong email or password, an expired link, too many
 * attempts, an outage with its reference), announced and focusable. Field errors show beside
 * their inputs instead.
 */
export function FormAlert({
  state,
  fields,
  ref,
}: {
  state: FormState;
  fields: readonly string[];
  ref: RefObject<HTMLDivElement | null>;
}) {
  if (!state) return null;
  const aboutAField = fields.some((f) => fieldErrorOf(state, f) !== undefined);
  if (aboutAField) return null;
  return (
    <Alert variant="destructive" ref={ref} tabIndex={-1}>
      <CircleAlertIcon />
      <AlertDescription>
        {state.message}
        {state.ref && <span className="block">{referenceText(state.ref)}</span>}
      </AlertDescription>
    </Alert>
  );
}
