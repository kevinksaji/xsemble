import { CircleAlertIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { Problem } from "@/lib/forms";

/**
 * A titled list of problems to fix (shadcn Alert), announced when it appears. A problem with
 * `focus` is a link to its input (SGDS error summary; DSS WU-10). Renders nothing when there are
 * none.
 *
 * Use `live={false}` for a checklist that updates as the user types ("Before you launch"), so
 * screen readers are not interrupted on every keystroke.
 */
export function ErrorSummary({
  title,
  problems,
  variant = "destructive",
  limit,
  live = true,
}: {
  title: string;
  problems: (string | Problem)[];
  variant?: "default" | "destructive";
  /** Show at most this many, with an "…and N more" line. */
  limit?: number;
  live?: boolean;
}) {
  if (problems.length === 0) return null;
  const all = problems.map((p) => (typeof p === "string" ? { message: p } : p));
  const shown = limit ? all.slice(0, limit) : all;
  return (
    <Alert
      variant={variant}
      role={live ? "alert" : "region"}
      aria-label={live ? undefined : title}
    >
      <CircleAlertIcon />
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
