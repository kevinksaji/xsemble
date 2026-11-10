"use client";

import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";

import { ErrorSummary } from "@/components/common/error-summary";
import { ActionBar } from "@/components/layout/action-bar";
import type { ImportResult } from "@/components/templates/import-excel";
import {
  TemplateBuilder,
  type TemplateForm,
} from "@/components/templates/template-builder";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  LaunchFormOutput,
  LaunchFormValues,
} from "@/lib/schemas/requests";

import type { LaunchStart, TemplateDraft } from "./launch-form";
import { RequestDetailsCard } from "./request-details-card";
import { type TemplateOption, TemplateStep } from "./template-step";

/**
 * 2.1 / 2.2 — step one: the template (a saved one as it is, or one being designed) with the
 * worksheet officers will see, and the request's details.
 */
export function TemplateDetailsStep({
  start,
  templates,
  template,
  draft,
  templateForm,
  detailsForm,
  onImported,
  prefillUpload,
  prefillFileName,
  problems,
  onNext,
}: {
  start: LaunchStart;
  templates: TemplateOption[];
  template: TemplateOption | null;
  draft: TemplateDraft | null;
  templateForm: TemplateForm;
  detailsForm: UseFormReturn<LaunchFormValues, unknown, LaunchFormOutput>;
  onImported: (result: ImportResult) => void;
  /** 2.7 — "Upload Excel" for pre-fill data, once a saved or copied template's columns are settled. */
  prefillUpload: ReactNode;
  /** The pre-fill file read so far, if any. */
  prefillFileName: string | null;
  problems: string[];
  onNext: () => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      {start === "existing" ? (
        <TemplateStep
          mode="existing"
          templates={templates}
          template={template}
        />
      ) : (
        <TemplateBuilder
          form={templateForm}
          basedOn={draft?.basedOn}
          excelImport={start === "blank" ? "columns-and-rows" : null}
          onImported={onImported}
          problemsTitle="Fix the template first"
        />
      )}

      {prefillUpload && (
        <Card>
          <CardHeader>
            <CardTitle>Pre-fill data (optional)</CardTitle>
            <CardDescription>
              Upload an Excel file to start officers with existing data. The
              first column is the PMC (each officer&apos;s name) and the other
              headers match this template&apos;s columns.
              {prefillFileName && ` Using ${prefillFileName}.`}
            </CardDescription>
          </CardHeader>
          <CardContent>{prefillUpload}</CardContent>
        </Card>
      )}

      <RequestDetailsCard form={detailsForm} />

      <ErrorSummary
        variant="default"
        title="Before you continue"
        problems={problems}
        live={false}
      />

      <ActionBar className="justify-end">
        <Button
          variant="ghost"
          render={<Link href="/requests" />}
          nativeButton={false}
        >
          Cancel
        </Button>
        <Button disabled={problems.length > 0} onClick={onNext}>
          Next: recipients and pre-fill
          <ArrowRightIcon />
        </Button>
      </ActionBar>
    </div>
  );
}
