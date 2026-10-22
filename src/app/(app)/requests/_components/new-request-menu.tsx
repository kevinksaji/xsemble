"use client";

import {
  ChevronDownIcon,
  CopyIcon,
  FilePlus2Icon,
  LayoutTemplateIcon,
  PlusIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * 2.1 — the three ways to start a request: use a template as it is, copy one, or start from
 * blank. Each goes straight to the launch page, which is where the template is chosen.
 */
export function NewRequestMenu({ hasTemplates }: { hasTemplates: boolean }) {
  const router = useRouter();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button />}>
        <PlusIcon />
        New Request
        <ChevronDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem
          onClick={() => router.push("/requests/new?start=existing")}
          disabled={!hasTemplates}
        >
          <LayoutTemplateIcon />
          <div className="flex flex-col">
            <span>Use existing template</span>
            <span className="text-xs text-muted-foreground">
              Launch with a template exactly as it is
            </span>
          </div>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => router.push("/requests/new?start=copy")}
          disabled={!hasTemplates}
        >
          <CopyIcon />
          <div className="flex flex-col">
            <span>Copy existing template</span>
            <span className="text-xs text-muted-foreground">
              Reuse a structure and edit a copy
            </span>
          </div>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => router.push("/requests/new?start=blank")}
        >
          <FilePlus2Icon />
          <div className="flex flex-col">
            <span>Start from blank</span>
            <span className="text-xs text-muted-foreground">
              Design a new template, or import Excel
            </span>
          </div>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
