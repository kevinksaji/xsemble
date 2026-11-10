"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { failureFromThrown, presentFailure } from "@/lib/errors/present";
import type { ActionFailure, ActionResult } from "@/lib/errors/result";

type SuccessData<R> = R extends { ok: true; data: infer D } ? D : never;
type Failure<R> = Extract<R, { ok: false }>;

type RunOptions<R> = {
  /** Toast shown on success. */
  success?: string | ((data: SuccessData<R>) => string);
  onSuccess?: (data: SuccessData<R>) => void;
  /** Runs with the full failure (field errors, code) after it is shown. */
  onError?: (failure: Failure<R>) => void;
  /**
   * The form shows invalid input and taken names beside its fields (`setServerErrors` in
   * `onError`), so those get no toast. Every other kind still does.
   */
  inline?: boolean;
  /** Re-fetch the page's Server Components after success (default true). */
  refresh?: boolean;
};

/** Error toasts stay long enough to read; persistent ones until closed (WCAG 2.2.1). */
const ERROR_TOAST_MS = 10_000;

/**
 * Calls a Server Action, turning a throw (offline, a crash outside `defineAction`) into a failure
 * like any other. Next.js redirects and `notFound()` still propagate to the router.
 */
export async function callAction<R extends ActionResult<unknown>>(
  action: () => Promise<R>,
): Promise<R | ActionFailure> {
  try {
    return await action();
  } catch (error) {
    unstable_rethrow(error);
    return failureFromThrown(error, { online: navigator.onLine });
  }
}

/**
 * The one way UI calls a Server Action outside a native form. `run` calls it in a transition
 * and, on failure, `report`s it by kind (`presentFailure`): a toast, then a refresh, a Reload
 * button or a return to sign-in as the kind needs. `report` is also for failures from calls made
 * outside `run`, such as autosave.
 */
export function useServerAction() {
  const router = useRouter();
  const [pending, start] = useTransition();

  function report(failure: ActionFailure, { inline = false } = {}) {
    const { toast: shown, recovery } = presentFailure(failure, { inline });
    if (shown)
      toast.error(shown.message, {
        id: failure.code,
        description: shown.description,
        duration: shown.persistent ? Infinity : ERROR_TOAST_MS,
        closeButton: true,
        ...(recovery === "reload" && {
          action: {
            label: "Reload",
            onClick: () => window.location.reload(),
          },
        }),
      });
    if (recovery === "refresh") router.refresh();
    if (recovery === "sign_in") router.push("/login");
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any success payload
  function run<R extends ActionResult<any>>(
    action: () => Promise<R>,
    options: RunOptions<R> = {},
  ) {
    start(async () => {
      const res = await callAction(action);
      if (!res.ok) {
        report(res, { inline: options.inline });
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

  return { pending, run, report };
}
