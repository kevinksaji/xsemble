"use client";

import { DownloadIcon, EyeIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { RowActionsMenu } from "@/components/common/row-actions-menu";
import { DeleteRequestDialog } from "@/components/requests/delete-request";

import type { RequestRow } from "./requests-table";

/** A request's "⋯" menu: view, download once completed, or delete after a confirmation (2.12). */
export function RequestActions({ request: r }: { request: RequestRow }) {
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <RowActionsMenu
        label={`Actions for ${r.name}`}
        actions={[
          { label: "View", icon: <EyeIcon />, href: `/requests/${r.ref}` },
          ...(r.status === "completed"
            ? [
                {
                  label: "Download",
                  icon: <DownloadIcon />,
                  downloadHref: `/api/requests/${r.ref}/export`,
                },
              ]
            : []),
          {
            label: "Delete",
            icon: <Trash2Icon />,
            destructive: true,
            separated: true,
            onClick: () => setDeleting(true),
          },
        ]}
      />
      <DeleteRequestDialog
        request={{
          ref: r.ref,
          name: r.name,
          worksheets: r.progress.total,
          approved: r.progress.approved,
        }}
        open={deleting}
        onOpenChange={setDeleting}
      />
    </>
  );
}
