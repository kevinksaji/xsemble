import { CircleAlertIcon } from "lucide-react";
import type { FieldErrors, FieldValues } from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { errorMessages } from "@/lib/forms";

/**
 * The errors about a whole form rather than one field: what `setServerErrors` puts on
 * `root.server…` when a Server Action names no field (or adds whole-form problems). Field errors
 * show beside their inputs (`FieldError`); this shows the rest at the top of the form, announced
 * when it appears. Renders nothing when there are none.
 */
export function FormErrors<T extends FieldValues>({
  errors,
}: {
  errors: FieldErrors<T>;
}) {
  const messages = errorMessages(errors.root);
  if (messages.length === 0) return null;
  return (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertDescription>
        {messages.length === 1 ? (
          messages[0]
        ) : (
          <ul className="list-disc pl-4">
            {messages.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
      </AlertDescription>
    </Alert>
  );
}
