"use client";

import { PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { GroupDialog } from "@/components/groups/group-dialog";
import { Button } from "@/components/ui/button";

export function NewGroupButton() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PlusIcon />
        New group
      </Button>
      <GroupDialog
        open={open}
        onOpenChange={setOpen}
        onSaved={() => router.refresh()}
      />
    </>
  );
}
