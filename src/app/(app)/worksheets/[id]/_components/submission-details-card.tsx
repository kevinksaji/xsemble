"use client";

import { searchApproversAction } from "@/actions/worksheets";
import { FactItem, FactList } from "@/components/common/key-value-item";
import { PersonPicker } from "@/components/common/person-picker";
import {
  Card,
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
import type { ApprovalLevel } from "@/lib/domain/approval-levels";

/** Someone picked as an approver. */
export type ChosenApprover = { id: string; name: string };

export const PROJECT_INPUT_ID = "worksheet-project";
/** The input of the approver picked for a level, for focusing it from the error summary. */
export const approverInputId = (level: number) => `worksheet-approver-${level}`;

/**
 * 3.4 — what the officer sets before submitting: the project the worksheet is for, and who
 * approves it at each of the request's levels. The approvers are fixed once it is first submitted;
 * while the worksheet is with its approvers, both are shown as facts.
 */
export function SubmissionDetailsCard({
  levels,
  project,
  chain,
  chainLocked,
  readOnly,
  errors,
  onProjectChange,
  onApproverChange,
}: {
  levels: readonly ApprovalLevel[];
  project: string;
  /** The approver picked for each level, by level. */
  chain: readonly (ChosenApprover | null)[];
  chainLocked: boolean;
  /** Not the officer's turn: show the details without inputs. */
  readOnly: boolean;
  /** Each detail's problem, from a refused submit or save: `project`, `chain.<level>`. */
  errors: Record<string, string | undefined>;
  onProjectChange: (project: string) => void;
  onApproverChange: (level: number, approver: ChosenApprover) => void;
}) {
  if (readOnly)
    return (
      <FactList className="flex flex-col gap-4">
        <FactItem label="Project">{project || "—"}</FactItem>
        {levels.map((level, index) => (
          <FactItem key={index} label={level.name}>
            {chain[index]?.name ?? "—"}
          </FactItem>
        ))}
      </FactList>
    );
  const projectError = errors.project;
  const chosenIds = chain.flatMap((c) => (c ? [c.id] : []));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Submission details</CardTitle>
        <CardDescription>
          Needed before you submit. Saved with your worksheet.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <Field data-invalid={Boolean(projectError)}>
            <FieldLabel htmlFor={PROJECT_INPUT_ID}>Project</FieldLabel>
            <Input
              id={PROJECT_INPUT_ID}
              value={project}
              maxLength={300}
              placeholder="For example, HR Portal 2"
              aria-invalid={Boolean(projectError) || undefined}
              aria-describedby={
                projectError ? `${PROJECT_INPUT_ID}-error` : undefined
              }
              onChange={(e) => onProjectChange(e.target.value)}
            />
            {projectError && (
              <FieldError id={`${PROJECT_INPUT_ID}-error`}>
                {projectError}
              </FieldError>
            )}
          </Field>
          {levels.map((level, index) => {
            const id = approverInputId(index);
            const error = errors[`chain.${index}`];
            const chosen = chain[index] ?? null;
            return (
              <Field key={index} data-invalid={Boolean(error)}>
                <FieldLabel htmlFor={id}>
                  {index + 1}. {level.name}
                </FieldLabel>
                <PersonPicker
                  id={id}
                  search={searchApproversAction}
                  value={chosen}
                  placeholder="Search by name or email"
                  disabled={chainLocked}
                  // 3.4 — nobody approves at two levels.
                  excludeIds={chosenIds.filter((p) => p !== chosen?.id)}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `${id}-error` : undefined}
                  onPick={(p) =>
                    onApproverChange(index, { id: p.id, name: p.name })
                  }
                />
                {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
              </Field>
            );
          })}
          <FieldDescription>
            {chainLocked
              ? "Your approvers are fixed after your first submission, so a returned worksheet goes back to them."
              : "Each level approves in turn, then the worksheet goes to the PMO. Your approvers are fixed once you submit."}
          </FieldDescription>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
