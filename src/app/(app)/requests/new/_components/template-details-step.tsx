"use client";

import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import type { UseFormReturn } from "react-hook-form";

import { ErrorSummary } from "@/components/common/error-summary";
import { ActionBar } from "@/components/layout/action-bar";
import type { ImportResult } from "@/components/templates/import-excel";
import {
  TemplateBuilder,
  type TemplateForm,
} from "@/components/templates/template-builder";
import { Button } from "@/components/ui/button";
import type { Problem } from "@/lib/forms";
import type {
  LaunchFormOutput,
  LaunchFormValues,
} from "@/lib/schemas/requests";

import type { LaunchStart } from "./launch-form";
import { RequestDetailsCard } from "./request-details-card";
import { type TemplateOption, TemplateStep } from "./template-step";

/**
 * 2.1 / 2.2 — step one: the template (a saved one as it is, or one being designed) with the
 * worksheet officers will see, and the request's details. Checked when the PMO clicks Next: its
 * problems are listed at the top of this step and shown at each field (SGDS).
 */
export function TemplateDetailsStep({
  start,
  templates,
  template,
  templateForm,
  detailsForm,
  onImported,
  problems,
  templateError,
  onNext,
}: {
  start: LaunchStart;
  templates: TemplateOption[];
  template: TemplateOption | null;
  templateForm: TemplateForm;
  detailsForm: UseFormReturn<LaunchFormValues, unknown, LaunchFormOutput>;
  onImported: (result: ImportResult) => void;
  problems: Problem[];
  /** The saved-template picker's own error ("Choose a template"). */
  templateError?: string;
  onNext: () => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      <ErrorSummary title="Fix these before you continue" problems={problems} />

      {start === "existing" ? (
        <TemplateStep
          mode="existing"
          templates={templates}
          template={template}
          error={templateError}
        />
      ) : (
        <TemplateBuilder
          form={templateForm}
          excelImport={start === "blank" ? "columns-and-rows" : null}
          onImported={onImported}
          summary={false}
        />
      )}

      <RequestDetailsCard form={detailsForm} />

      <ActionBar className="justify-end">
        <Button
          variant="ghost"
          render={<Link href="/requests" />}
          nativeButton={false}
        >
          Cancel
        </Button>
        <Button onClick={onNext}>
          Next: recipients and pre-fill
          <ArrowRightIcon />
        </Button>
      </ActionBar>
    </div>
  );
}
