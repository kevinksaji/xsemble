"use client";

import { KeyRoundIcon, UserPlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  issueResetLinkAction,
  setDisabledAction,
  setPmoAction,
  type SetupLink,
} from "@/actions/accounts";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import {
  DataTable,
  type DataTableColumn,
  DataTableToolbar,
  TwoLineCell,
} from "@/components/common/data-table";
import {
  type RowAction,
  RowActionsMenu,
} from "@/components/common/row-actions-menu";
import { ToneBadge } from "@/components/common/tone";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { AccountListRow } from "@/data/accounts";
import { useServerAction } from "@/hooks/use-server-action";
import { formatDateTime } from "@/lib/domain/deadline";

import { AccountDialog, type AccountDraft } from "./account-dialog";
import { SetupLinkDialog } from "./setup-link-dialog";

const NEW_ACCOUNT: AccountDraft = {
  personId: null,
  name: "",
  email: "",
  department: "",
  isPmo: false,
};

/** 7.2 — super admin account management. */
export function AccountsTable({
  accounts,
  selfId,
}: {
  accounts: AccountListRow[];
  selfId: string;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState<{
    key: number;
    value: AccountDraft;
  } | null>(null);
  const [link, setLink] = useState<SetupLink | null>(null);
  const [disabling, setDisabling] = useState<AccountListRow | null>(null);
  const { pending, run } = useServerAction();

  const issueLink = (userId: string) =>
    run(() => issueResetLinkAction({ userId }), {
      onSuccess: setLink,
      refresh: false,
    });

  const openDraft = (value: AccountDraft) =>
    setDraft({ key: Date.now(), value });

  const columns: DataTableColumn<AccountListRow>[] = [
    {
      id: "person",
      accessorKey: "name",
      header: "Person",
      cell: ({ row: { original: a } }) => (
        <TwoLineCell
          title={a.name}
          detail={[a.department, a.email].filter(Boolean).join(" · ")}
        />
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => <AccountStatusBadge account={row.original} />,
    },
    {
      id: "pmo",
      header: "PMO",
      cell: ({ row: { original: a } }) => {
        // Only accounts can be made PMO, and the super admin's role never changes.
        const { userId } = a;
        return userId && a.role !== "super_admin" ? (
          <Switch
            checked={a.role === "pmo"}
            disabled={pending}
            aria-label={`PMO for ${a.name}`}
            onCheckedChange={(on) =>
              run(() => setPmoAction({ userId, isPmo: on }), {
                success: on ? "PMO granted" : "PMO removed",
              })
            }
          />
        ) : (
          <span className="text-muted-foreground">—</span>
        );
      },
    },
    {
      id: "lastLogin",
      header: "Last sign-in",
      cell: ({ row }) =>
        row.original.lastLoginAt
          ? formatDateTime(new Date(row.original.lastLoginAt))
          : "Never",
    },
    {
      id: "actions",
      meta: { className: "w-10 text-right" },
      cell: ({ row: { original: a } }) => {
        // Link, disable and enable only apply to people with an account.
        const { userId } = a;
        return (
          <RowActions
            account={a}
            isSelf={userId === selfId}
            disabled={pending}
            onActivate={() =>
              openDraft({
                personId: a.personId,
                name: a.name,
                email: "",
                department: "",
                isPmo: false,
              })
            }
            onIssueLink={() => userId && issueLink(userId)}
            onDisable={() => setDisabling(a)}
            onEnable={() =>
              userId &&
              run(() => setDisabledAction({ userId, disabled: false }), {
                success: "Account re-enabled",
              })
            }
          />
        );
      },
    },
    // Hidden: searchable email and department.
    {
      id: "details",
      accessorFn: (a) => [a.email, a.department].filter(Boolean).join(" "),
    },
  ];

  return (
    <section className="flex flex-col gap-3">
      <DataTableToolbar
        search={q}
        onSearchChange={setQ}
        placeholder="Search name or email"
      >
        <Button className="ml-auto" onClick={() => openDraft(NEW_ACCOUNT)}>
          <UserPlusIcon />
          New account
        </Button>
      </DataTableToolbar>
      <DataTable
        columns={columns}
        data={accounts}
        getRowId={(a) => a.userId ?? a.personId ?? a.name}
        search={q}
        hiddenColumns={["details"]}
        emptyMessage="No one matches."
      />

      {draft && (
        <AccountDialog
          key={draft.key}
          initial={draft.value}
          onClose={() => setDraft(null)}
          onCreated={(created) => {
            setDraft(null);
            setLink(created);
            router.refresh();
          }}
        />
      )}
      {link && <SetupLinkDialog link={link} onClose={() => setLink(null)} />}
      <ConfirmDialog
        open={disabling !== null}
        onOpenChange={(o) => !o && setDisabling(null)}
        title={`Disable ${disabling?.name ?? "this account"}?`}
        description="They are signed out immediately and cannot sign in until the account is re-enabled. Their worksheets and history are kept."
        confirmLabel="Disable account"
        destructive
        pending={pending}
        onConfirm={() => {
          const userId = disabling?.userId;
          if (!userId) return;
          run(() => setDisabledAction({ userId, disabled: true }), {
            success: "Account disabled",
          });
          setDisabling(null);
        }}
      />
    </section>
  );
}

const ACCOUNT_STATUS = {
  pending: { label: "Setup pending", tone: "neutral" },
  active: { label: "Active", tone: "success" },
  disabled: { label: "Disabled", tone: "danger" },
} as const;

function AccountStatusBadge({ account: a }: { account: AccountListRow }) {
  return (
    <>
      {a.role === "super_admin" ? (
        <Badge>Super admin</Badge>
      ) : !a.status ? (
        <Badge variant="outline">No account</Badge>
      ) : (
        <ToneBadge tone={ACCOUNT_STATUS[a.status].tone}>
          {ACCOUNT_STATUS[a.status].label}
        </ToneBadge>
      )}
      {a.isLocked && (
        <Badge variant="outline" className="ml-1">
          Locked
        </Badge>
      )}
    </>
  );
}

/** The "⋯" actions available for one account row. */
function RowActions({
  account: a,
  isSelf,
  disabled,
  onActivate,
  onIssueLink,
  onDisable,
  onEnable,
}: {
  account: AccountListRow;
  isSelf: boolean;
  disabled: boolean;
  onActivate: () => void;
  onIssueLink: () => void;
  onDisable: () => void;
  onEnable: () => void;
}) {
  const manageable = Boolean(a.userId) && a.role !== "super_admin";
  const canActivate = !a.userId && Boolean(a.personId);
  const actions: RowAction[] = [];
  if (canActivate)
    actions.push({
      label: "Activate account",
      icon: <UserPlusIcon />,
      onClick: onActivate,
    });
  if (manageable && a.status !== "disabled")
    actions.push({
      label: a.status === "pending" ? "New setup link" : "Reset link",
      icon: <KeyRoundIcon />,
      onClick: onIssueLink,
    });
  if (manageable && !isSelf)
    actions.push(
      a.status === "disabled"
        ? { label: "Enable account", onClick: onEnable, separated: true }
        : {
            label: "Disable account",
            onClick: onDisable,
            destructive: true,
            separated: true,
          },
    );
  return (
    <RowActionsMenu
      label={`Actions for ${a.name}`}
      actions={actions}
      disabled={disabled}
    />
  );
}
