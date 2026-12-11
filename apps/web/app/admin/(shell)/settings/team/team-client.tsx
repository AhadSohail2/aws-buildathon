"use client";

import {
  Avatar,
  Button,
  DataCell,
  DataHeader,
  DataRow,
  DataRowGroup,
  DataTable,
  Field,
  Pill,
  RowMenu,
  Select,
  col,
  columns,
  cx,
  type MenuEntry,
} from "@crackastore/ui";
import { LogOut, MailPlus, RotateCw, ShieldCheck, UserMinus, UserRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { changeRole, inviteMember, removeMember, resendInvite, revokeInvite, type TeamResult } from "@/lib/admin/team-actions";

type Role = "owner" | "staff";

export interface MemberRow {
  userId: string;
  name: string;
  email: string;
  role: Role;
  joined: string;
  you: boolean;
}

export interface InviteRow {
  id: string;
  email: string;
  role: Role;
  invitedBy: string;
  sent: string;
  expired: boolean;
}

const ROLE_OPTIONS = [
  { value: "staff" as const, label: "Staff · orders, products, dispatch" },
  { value: "owner" as const, label: "Owner · everything, incl. team & billing" },
];

const memberCols = columns(col.fill(), col.fixed(110), col.fixed(130), col.fixed(36));
const inviteCols = columns(col.fill(), col.fixed(110), col.fixed(180), col.fixed(36));

function useTeamAction() {
  const router = useRouter();
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<TeamResult>, after?: () => void) =>
    startTransition(async () => {
      const r = await fn();
      setMessage(r.ok ? { text: r.message } : { text: r.error, error: true });
      if (r.ok) after?.();
      router.refresh();
    });
  return { message, pending, run };
}

function Message({ message }: { message: { text: string; error?: boolean } | null }) {
  return message ? (
    <p aria-live="polite" className={cx("text-sm", message.error ? "text-red" : "text-green")}>
      {message.text}
    </p>
  ) : null;
}

export function InviteForm() {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("staff");
  const { message, pending, run } = useTeamAction();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => inviteMember(email, role), () => setEmail(""));
      }}
    >
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_20rem_auto] md:items-end">
        <Field label="Email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@example.com" required />
        <Select<Role> label="Role" value={role} onValueChange={setRole} options={ROLE_OPTIONS} />
        <Button type="submit" icon={<MailPlus aria-hidden />} disabled={pending || !email.trim()}>
          {pending ? "Sending…" : "Send invite"}
        </Button>
      </div>
      <Message message={message} />
    </form>
  );
}

export function MembersTable({ members, canManage }: { members: MemberRow[]; canManage: boolean }) {
  const { message, pending, run } = useTeamAction();
  const [removing, setRemoving] = useState<MemberRow | null>(null);

  const entries = (m: MemberRow): MenuEntry[] =>
    canManage
      ? [
          m.role === "owner"
            ? { id: "staff", label: "Make staff", icon: <UserRound />, onSelect: () => run(() => changeRole(m.userId, "staff")) }
            : { id: "owner", label: "Make owner", icon: <ShieldCheck />, onSelect: () => run(() => changeRole(m.userId, "owner")) },
          { kind: "separator", id: "s" },
          { id: "remove", label: m.you ? "Leave this store" : "Remove from team", icon: m.you ? <LogOut /> : <UserMinus />, danger: true, onSelect: () => setRemoving(m) },
        ]
      : m.you
        ? [{ id: "leave", label: "Leave this store", icon: <LogOut />, danger: true, onSelect: () => setRemoving(m) }]
        : [];

  return (
    <div className="flex flex-col gap-3">
      <Message message={message} />
      <div className="overflow-x-auto">
        <DataTable label="Team members" columns={memberCols} className="min-w-140">
          <DataHeader>
            <DataCell header>Member</DataCell>
            <DataCell header>Role</DataCell>
            <DataCell header>Joined</DataCell>
            <DataCell header>
              <span className="sr-only">Actions</span>
            </DataCell>
          </DataHeader>
          <DataRowGroup>
            {members.map((m) => {
              const items = entries(m);
              return (
                <DataRow key={m.userId} divided>
                  <DataCell>
                    <div className="flex items-center gap-3">
                      <Avatar shape="circle" size="sm" tone={m.role === "owner" ? "gold" : "ink"}>
                        {m.name.charAt(0).toUpperCase()}
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          {m.name}
                          {m.you ? <span className="font-normal text-mute"> (you)</span> : null}
                        </p>
                        <p className="truncate text-xs text-mute">{m.email}</p>
                      </div>
                    </div>
                  </DataCell>
                  <DataCell>
                    <Pill tone={m.role === "owner" ? "gold" : "neutral"}>{m.role === "owner" ? "Owner" : "Staff"}</Pill>
                  </DataCell>
                  <DataCell muted className="text-xs">
                    {m.joined}
                  </DataCell>
                  <DataCell>{items.length ? <RowMenu label={m.name} entries={items} disabled={pending} /> : null}</DataCell>
                </DataRow>
              );
            })}
          </DataRowGroup>
        </DataTable>
      </div>
      <ConfirmDialog
        open={removing !== null}
        title={removing?.you ? "Leave this store?" : `Remove ${removing?.name ?? ""}?`}
        confirmLabel={removing?.you ? "Leave" : "Remove"}
        danger
        pending={pending}
        onConfirm={() => removing && run(() => removeMember(removing.userId), () => setRemoving(null))}
        onClose={() => setRemoving(null)}
      >
        {removing?.you ? "You’ll lose access until an owner invites you again." : "They lose access to this store straight away. You can invite them again later."}
      </ConfirmDialog>
    </div>
  );
}

export function InvitesTable({ invites, canManage }: { invites: InviteRow[]; canManage: boolean }) {
  const { message, pending, run } = useTeamAction();
  return (
    <div className="flex flex-col gap-3">
      <Message message={message} />
      <div className="overflow-x-auto">
        <DataTable label="Pending invites" columns={inviteCols} className="min-w-140">
          <DataHeader>
            <DataCell header>Email</DataCell>
            <DataCell header>Role</DataCell>
            <DataCell header>Sent</DataCell>
            <DataCell header>
              <span className="sr-only">Actions</span>
            </DataCell>
          </DataHeader>
          <DataRowGroup>
            {invites.map((i) => (
              <DataRow key={i.id} divided>
                <DataCell>
                  <p className="truncate font-medium">{i.email}</p>
                  <p className="truncate text-xs text-mute">Invited by {i.invitedBy}</p>
                </DataCell>
                <DataCell>
                  <Pill tone="neutral">{i.role === "owner" ? "Owner" : "Staff"}</Pill>
                </DataCell>
                <DataCell className="text-xs">{i.expired ? <span className="text-red">Expired · sent {i.sent}</span> : <span className="text-mute">{i.sent}</span>}</DataCell>
                <DataCell>
                  {canManage ? (
                    <RowMenu
                      label={`Invite for ${i.email}`}
                      disabled={pending}
                      entries={[
                        { id: "resend", label: "Resend invite", icon: <RotateCw />, onSelect: () => run(() => resendInvite(i.id)) },
                        { id: "revoke", label: "Cancel invite", icon: <X />, danger: true, onSelect: () => run(() => revokeInvite(i.id)) },
                      ]}
                    />
                  ) : null}
                </DataCell>
              </DataRow>
            ))}
          </DataRowGroup>
        </DataTable>
      </div>
    </div>
  );
}
