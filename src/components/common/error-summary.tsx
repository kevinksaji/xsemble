import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** A titled list of problems to fix (shadcn Alert). Renders nothing when there are none. */
export function ErrorSummary({
  title,
  problems,
  variant = "destructive",
  limit,
}: {
  title: string;
  problems: string[];
  variant?: "default" | "destructive";
  /** Show at most this many, with an "…and N more" line. */
  limit?: number;
}) {
  if (problems.length === 0) return null;
  const shown = limit ? problems.slice(0, limit) : problems;
  return (
    <Alert variant={variant}>
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <ul className="list-disc pl-4">
          {shown.map((p) => (
            <li key={p}>{p}</li>
          ))}
          {shown.length < problems.length && (
            <li>…and {problems.length - shown.length} more</li>
          )}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
