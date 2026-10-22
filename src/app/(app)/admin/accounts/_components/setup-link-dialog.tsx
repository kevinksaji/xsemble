"use client";

import { CopyIcon } from "lucide-react";
import { toast } from "sonner";

import type { SetupLink } from "@/actions/accounts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { formatDateTime } from "@/lib/domain/deadline";

/** Shows a freshly issued one-time setup / reset link exactly once (7.2, 72 h). */
export function SetupLinkDialog({
  link,
  onClose,
}: {
  link: SetupLink;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>One-time link for {link.email}</DialogTitle>
          <DialogDescription>
            Pass this on securely. It works once and expires{" "}
            {formatDateTime(new Date(link.expiresAt))} (72 hours). It won&apos;t
            be shown again — issue a new one if it&apos;s lost.
          </DialogDescription>
        </DialogHeader>
        <InputGroup>
          <InputGroupInput
            readOnly
            value={link.url}
            onFocus={(e) => e.target.select()}
            aria-label="Setup link"
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              aria-label="Copy link"
              onClick={async () => {
                await navigator.clipboard.writeText(link.url);
                toast.success("Link copied");
              }}
            >
              <CopyIcon />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
