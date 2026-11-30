"use client";

import { MessageSquareIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import {
  addRemarkAction,
  markRemarksReadAction,
  updateRemarkAction,
} from "@/actions/remarks";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
} from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { RemarkView } from "@/data/worksheets";
import { useServerAction } from "@/hooks/use-server-action";
import { formatDateTime } from "@/lib/domain/deadline";
import { initials } from "@/lib/utils";
import { cn } from "@/lib/utils";

// "Draft saved on this browser" — an unsent remark lives in localStorage, keyed per worksheet.
const DRAFT_EVENT = "xsemble:draft";
// Fallback when storage is unavailable (private mode, blocked) so typing still works.
const memoryDrafts = new Map<string, string>();

function readDraft(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return memoryDrafts.get(key) ?? "";
  }
}

function useBrowserDraft(key: string) {
  const value = useSyncExternalStore(
    (notify) => {
      window.addEventListener(DRAFT_EVENT, notify);
      window.addEventListener("storage", notify);
      return () => {
        window.removeEventListener(DRAFT_EVENT, notify);
        window.removeEventListener("storage", notify);
      };
    },
    () => readDraft(key),
    () => "",
  );
  const set = (v: string) => {
    try {
      if (v) localStorage.setItem(key, v);
      else localStorage.removeItem(key);
    } catch {
      if (v) memoryDrafts.set(key, v);
      else memoryDrafts.delete(key);
    }
    window.dispatchEvent(new Event(DRAFT_EVENT));
  };
  return [value, set] as const;
}

export function RemarksPanel({
  submissionId,
  remarks,
  viewerId,
  canRemark,
  placeholder,
  helper,
}: {
  submissionId: string;
  remarks: RemarkView[];
  /** Own remarks align to the end of the thread. */
  viewerId: string;
  canRemark: boolean;
  placeholder: string;
  helper?: string;
}) {
  const [draft, setDraft] = useBrowserDraft(
    `xsemble:remark-draft:${submissionId}`,
  );
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(
    null,
  );
  const { pending, run } = useServerAction();
  const [deleting, setDeleting] = useState<string | null>(null);

  // 3.5 — opening the thread clears the "new remark" indicator.
  useEffect(() => {
    void markRemarksReadAction({ submissionId });
  }, [submissionId, remarks.length]);

  const send = () =>
    run(() => addRemarkAction({ submissionId, body: draft }), {
      onSuccess: () => setDraft(""),
    });

  const saveEdit = (remarkId: string, body: string) =>
    run(() => updateRemarkAction({ remarkId, body }), {
      onSuccess: () => setEditing(null),
    });

  const remove = (remarkId: string) =>
    run(() => updateRemarkAction({ remarkId, body: null }), {
      onSuccess: () => setDeleting(null),
    });

  const people = new Set(remarks.map((r) => r.authorName));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquareIcon className="size-4" />
          Remarks
        </CardTitle>
        <CardDescription>
          {remarks.length} message{remarks.length === 1 ? "" : "s"}
          {people.size > 0 && ` · ${[...people].join(" & ")}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {helper && <p className="text-xs text-muted-foreground">{helper}</p>}
        {remarks.length === 0 ? (
          <Empty className="border py-6">
            <EmptyHeader>
              <EmptyTitle className="text-sm">No remarks yet</EmptyTitle>
              <EmptyDescription className="text-xs">
                Remarks are shared between the officer and their approvers.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          // Bounded thread that keeps the newest remark in view (shadcn MessageScroller).
          <MessageScrollerProvider>
            <MessageScroller className="h-auto max-h-96">
              <MessageScrollerViewport className="max-h-96">
                <MessageScrollerContent className="gap-4 pr-1">
                  {remarks.map((r) => {
                    const own = r.authorUserId === viewerId;
                    const align = own ? "end" : "start";
                    return (
                      <MessageScrollerItem
                        key={r.id}
                        messageId={r.id}
                        scrollAnchor={own}
                      >
                        <Message align={align}>
                          <MessageAvatar>
                            <Avatar size="sm" title={r.authorName}>
                              <AvatarFallback
                                className={cn(
                                  r.author.kind === "approver" &&
                                    "bg-primary/15 text-primary",
                                )}
                              >
                                {initials(r.authorName)}
                              </AvatarFallback>
                            </Avatar>
                          </MessageAvatar>
                          <MessageContent className="gap-1">
                            {editing?.id === r.id ? (
                              <div className="flex w-full flex-col gap-2">
                                <Textarea
                                  value={editing.body}
                                  onChange={(e) =>
                                    setEditing({
                                      id: r.id,
                                      body: e.target.value,
                                    })
                                  }
                                  aria-label="Edit remark"
                                />
                                <div className="flex gap-2">
                                  <Button
                                    size="sm"
                                    disabled={pending || !editing.body.trim()}
                                    onClick={() =>
                                      saveEdit(editing.id, editing.body)
                                    }
                                  >
                                    Save
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setEditing(null)}
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <Bubble
                                variant={own ? "tinted" : "muted"}
                                align={align}
                              >
                                <BubbleContent className="whitespace-pre-wrap">
                                  {r.body}
                                </BubbleContent>
                              </Bubble>
                            )}
                            <MessageFooter className="gap-1">
                              {r.author.kind !== "other" && (
                                <span>
                                  {r.author.kind === "approver"
                                    ? r.author.levelName
                                    : "Officer"}{" "}
                                  ·
                                </span>
                              )}
                              <time dateTime={r.createdAt.toISOString()}>
                                {formatDateTime(r.createdAt)}
                                {r.editedAt && " · edited"}
                              </time>
                              {r.canEdit && editing?.id !== r.id && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="xs"
                                    aria-label="Edit remark"
                                    onClick={() =>
                                      setEditing({ id: r.id, body: r.body })
                                    }
                                  >
                                    <PencilIcon />
                                    Edit
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="xs"
                                    aria-label="Delete remark"
                                    disabled={pending}
                                    onClick={() => setDeleting(r.id)}
                                  >
                                    <Trash2Icon />
                                    Delete
                                  </Button>
                                </>
                              )}
                            </MessageFooter>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    );
                  })}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton />
            </MessageScroller>
          </MessageScrollerProvider>
        )}
        {canRemark && (
          <InputGroup>
            <InputGroupTextarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={placeholder}
              aria-label="New remark"
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  (e.metaKey || e.ctrlKey) &&
                  draft.trim()
                ) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <InputGroupAddon align="block-end">
              <InputGroupText className="text-xs whitespace-nowrap">
                <KbdGroup>
                  <Kbd>⌘/Ctrl</Kbd>
                  <Kbd>Enter</Kbd>
                </KbdGroup>
                to send
              </InputGroupText>
              <InputGroupButton
                variant="default"
                size="sm"
                className="ml-auto"
                disabled={pending || !draft.trim()}
                onClick={send}
              >
                {pending && <Spinner />}
                Add remark
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        )}
        {canRemark && (
          <p className="-mt-2 text-xs text-muted-foreground">
            Unsent drafts are saved on this browser.
          </p>
        )}
      </CardContent>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this remark?"
        description="It has not been shared yet, so no one else has seen it."
        confirmLabel="Delete"
        destructive
        pending={pending}
        onConfirm={() => deleting && remove(deleting)}
      />
    </Card>
  );
}
