"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import type { ActionFailure, ActionResult } from "@/lib/errors/result";

type SuccessData<R> = R extends { ok: true; data: infer D } ? D : never;
type Failure<R> = Extract<R, { ok: false }>;

type RunOptions<R> = {
  /** Toast shown on success. */
  success?: string | ((data: SuccessData<R>) => string);
  onSuccess?: (data: SuccessData<R>) => void;
  /** Runs after the error toast, with the full failure (e.g. field issues). */
  onError?: (failure: Failure<R>) => void;
  /** Re-fetch the page's Server Components after success (default true). */
  refresh?: boolean;
};

/**
 * What the error toast says beneath the message: the whole-form problems that came with it
 * (e.g. why a pre-fill file was refused), and the reference for an unexpected failure.
 */
function failureDetail(failure: ActionFailure): string | undefined {
  const lines = [...(failure.fieldErrors?.[""] ?? [])];
  if (failure.ref) lines.push(`Reference: ${failure.ref}`);
  return lines.length > 0 ? lines.join(" ") : undefined;
}

/**
 * The one way UI calls a Server Action outside a form: runs it in a transition, toasts the
 * error on failure, and refreshes server data on success.
 */
export function useServerAction() {
  const router = useRouter();
  const [pending, start] = useTransition();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any success payload
  function run<R extends ActionResult<any>>(
    action: () => Promise<R>,
    options: RunOptions<R> = {},
  ) {
    start(async () => {
      const res = await action();
      if (!res.ok) {
        toast.error(res.message, { description: failureDetail(res) });
        options.onError?.(res as Failure<R>);
        return;
      }
      const data = (res as { data: SuccessData<R> }).data;
      const message =
        typeof options.success === "function"
          ? options.success(data)
          : options.success;
      if (message) toast.success(message);
      options.onSuccess?.(data);
      if (options.refresh !== false) router.refresh();
    });
  }

  return { pending, run };
}
