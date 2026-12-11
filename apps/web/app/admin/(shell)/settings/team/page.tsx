import { Card, CardDescription, CardTitle, NavTabs, PageHeader } from "@crackastore/ui";
import { prisma, withTenant } from "@crackastore/db";
import type { Metadata } from "next";
import { getAdminContext } from "@/lib/data/tenant";
import { formatShortDate } from "@/lib/format";
import { SETTINGS_TABS } from "../tabs";
import { InviteForm, InvitesTable, MembersTable, type InviteRow, type MemberRow } from "./team-client";

export const metadata: Metadata = { title: "Team" };

export default async function TeamSettingsPage() {
  const { tenant, user, role, repo } = await getAdminContext();
  const [memberships, invites] = await Promise.all([
    prisma().membership.findMany({
      where: { tenantId: tenant.id },
      include: { user: { select: { name: true, email: true } } },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    }),
    withTenant(tenant.id, (tx) => tx.invite.findMany({ where: { acceptedAt: null }, orderBy: { createdAt: "desc" } })),
  ]);
  const canManage = role === "owner";
  const now = Date.parse(repo.now());

  const members: MemberRow[] = memberships.map((m) => ({
    userId: m.userId, name: m.user.name, email: m.user.email, role: m.role, joined: formatShortDate(m.createdAt.toISOString()), you: m.userId === user.id,
  }));
  const pending: InviteRow[] = invites.map((i) => ({
    id: i.id, email: i.email, role: i.role, invitedBy: i.invitedBy, sent: formatShortDate(i.createdAt.toISOString()), expired: i.expiresAt.getTime() < now,
  }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Settings · Team" title="Who runs the store" />
      <NavTabs label="Settings sections" tabs={SETTINGS_TABS} current="/admin/settings/team" />

      {canManage ? (
        <Card className="flex flex-col gap-4">
          <div>
            <CardTitle>Invite a teammate</CardTitle>
            <CardDescription>They get an email with a link that works for 7 days. Staff can’t change the team or billing.</CardDescription>
          </div>
          <InviteForm />
        </Card>
      ) : (
        <p className="rounded-row bg-gold-wash px-4 py-3 text-sm">You’re staff on {tenant.name}. Ask an owner to invite people or change roles.</p>
      )}

      <Card className="flex flex-col gap-4">
        <CardTitle>
          Team · {members.length} {members.length === 1 ? "person" : "people"}
        </CardTitle>
        <MembersTable members={members} canManage={canManage} />
      </Card>

      {pending.length ? (
        <Card className="flex flex-col gap-4">
          <CardTitle>Pending invites</CardTitle>
          <InvitesTable invites={pending} canManage={canManage} />
        </Card>
      ) : null}
    </div>
  );
}
