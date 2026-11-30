"use client";

import { useCallback, useRef, useState } from "react";

import { callAction, useServerAction } from "@/hooks/use-server-action";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes-warning";
import { type ActionFailure, type ActionResult, ok } from "@/lib/errors/result";

export type SaveState = "saved" | "dirty" | "saving" | "error";

type Saved = ActionResult<{ revision: number }>;

const AUTOSAVE_MS = 1200;

/**
 * 3.2 / 4.2 — a worksheet draft that saves itself shortly after the last edit. Saves run one at a
 * time, each naming the revision it starts from, so a stale tab is refused rather than
 * overwriting newer work. `save` gets the draft to save and the last saved one, so it can send
 * only what changed. `flush` saves pending edits now (before a submit or a decision). A refused
 * autosave goes to `onError` (to show at its fields), or is reported by kind.
 */
export function useWorksheetAutosave<T extends object>({
  initial,
  revision: initialRevision,
  save,
  onError,
}: {
  initial: T;
  revision: number;
  save: (draft: T, saved: T, revision: number) => Promise<Saved>;
  onError?: (failure: ActionFailure) => void;
}) {
  const { report } = useServerAction();
  const [draft, setDraft] = useState(initial);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const revision = useRef(initialRevision);
  const latest = useRef(initial);
  const saved = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<Promise<Saved> | null>(null);

  const flush = useCallback(async (): Promise<Saved> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (inflight.current) await inflight.current;
    const snapshot = latest.current;
    if (snapshot === saved.current) return ok({ revision: revision.current });
    setSaveState("saving");
    const saving = callAction(() =>
      save(snapshot, saved.current, revision.current),
    ).then((res) => {
      if (res.ok) {
        revision.current = res.data.revision;
        saved.current = snapshot;
        setSaveState(latest.current === snapshot ? "saved" : "dirty");
      } else setSaveState("error");
      return res;
    });
    inflight.current = saving;
    const res = await saving;
    inflight.current = null;
    return res;
  }, [save]);

  /** Applies an edit and autosaves it shortly after the last one. */
  const change = (patch: Partial<T>) => {
    const next = { ...latest.current, ...patch };
    setDraft(next);
    latest.current = next;
    setSaveState("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(
      () =>
        void flush().then((res) => {
          if (!res.ok) (onError ?? report)(res);
        }),
      AUTOSAVE_MS,
    );
  };

  // Ask before leaving the page with edits that are not saved yet.
  useUnsavedChangesWarning(saveState === "dirty" || saveState === "saving");

  return {
    draft,
    change,
    saveState,
    flush,
    /** The revision the next write starts from. */
    revision: () => revision.current,
  };
}
