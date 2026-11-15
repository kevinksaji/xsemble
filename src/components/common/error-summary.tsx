import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react";
import { useEffect, useRef } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { Problem } from "@/lib/forms";
import { cn } from "@/lib/utils";

import { TONE_SURFACE_CLASSES, TONE_TEXT_CLASSES } from "./tone";

/**
 * A titled list of problems to fix (shadcn Alert), announced when it appears. A problem with
 * `focus` is a link to its input (SGDS error summary; DSS WU-10). Renders nothing when there are
 * none.
 *
 * Two tones, so the two kinds of list look different:
 * - `error` (red, the default): a submit was refused and these must be fixed — a save, Next or
 *   Launch with problems, a file that cannot be used.
 * - `warning` (orange): a partial result that does not block ("Some rows were skipped").
 *
 * Shown when the user submits (SGDS error summary), always together with an error at each field.
 * Pass `focusKey` (a count of submits) when the problems are not all tied to a field: each
 * refused submit then moves focus to the summary. Use `live={false}` for a list that changes as
 * the user types, so screen readers are not interrupted on every keystroke.
 */
export function ErrorSummary({
  title,
  problems,
  tone = "error",
  limit,
  live = true,
  focusKey,
}: {
  title: string;
  problems: (string | Problem)[];
  tone?: "error" | "warning";
  /** Show at most this many, with an "…and N more" line. */
  limit?: number;
  live?: boolean;
  /** Changes on each refused submit; the summary then takes focus. */
  focusKey?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusKey) ref.current?.focus();
  }, [focusKey]);
  if (problems.length === 0) return null;
  const all = problems.map((p) => (typeof p === "string" ? { message: p } : p));
  const shown = limit ? all.slice(0, limit) : all;
  return (
    <Alert
      ref={ref}
      tabIndex={-1}
      variant={tone === "error" ? "destructive" : "default"}
      className={cn(
        tone === "warning" &&
          `${TONE_SURFACE_CLASSES.warning} ${TONE_TEXT_CLASSES.warning}`,
      )}
      role={live ? "alert" : "region"}
      aria-label={live ? undefined : title}
    >
      {tone === "error" ? <CircleAlertIcon /> : <TriangleAlertIcon />}
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <ul className="list-disc pl-4">
          {shown.map(({ message, focus }) => (
            <li key={message}>
              {focus ? (
                <button
                  type="button"
                  className="text-left underline underline-offset-4 hover:no-underline"
                  onClick={focus}
                >
                  {message}
                </button>
              ) : (
                message
              )}
            </li>
          ))}
          {shown.length < all.length && (
            <li>…and {all.length - shown.length} more</li>
          )}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
