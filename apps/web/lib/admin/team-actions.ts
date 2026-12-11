"use server";

import { createHash, randomBytes } from "node:crypto";
import { prisma, withTenant } from "@crackastore/db";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { activeStoreCookieOptions, clearActiveStoreCookie } from "@crackastore/auth";
import { ACTIVE_STORE_COOKIE, getAdminContext, getSession } from "../data/tenant";
import { emailLayout, sendEmail } from "../email";

/**
 * Store team: invites, roles, removal. Only owners change the team, and a
 * store always keeps at least one owner. Invite tokens are random; only
 * their SHA-256 is stored, so a database leak can't be used to join a store.
 */

export type TeamResult = { ok: true; message: string } | { ok: false; error: string };
type Role = "owner" | "staff";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const INVITE_DAYS = 7;
const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");
const isRole = (r: unknown): r is Role => r === "owner" || r === "staff";

async function requireOwner() {
  const ctx = await getAdminContext();
  if (ctx.role !== "owner") throw new Error("Only store owners can change the team.");
  return ctx;
}

/** Absolute URL of this admin, for links in emails. */
async function origin() {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function sendInviteEmail(to: string, storeName: string, inviter: string, role: Role, link: string) {
  await sendEmail({
    to,
    subject: `${inviter} invited you to ${storeName} on CrackAStore`,
    text: `${inviter} invited you to help run ${storeName} as ${role === "owner" ? "an owner" : "staff"}.\n\nAccept: ${link}\n\nThe link works for ${INVITE_DAYS} days.`,
    html: emailLayout({
      heading: `Join ${storeName}`,
      body: `${inviter} invited you to help run ${storeName} as ${role === "owner" ? "an owner" : "staff"}. The link works for ${INVITE_DAYS} days.`,
      cta: { label: "Accept invite", url: link },
    }),
  });
}

/** Create (or replace) an invite and email it. */
export async function inviteMember(rawEmail: string, role: Role): Promise<TeamResult> {
  const email = String(rawEmail ?? "").trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 200) return { ok: false, error: "Enter a valid email address." };
  if (!isRole(role)) return { ok: false, error: "Pick a role." };
  let ctx;
  try {
    ctx = await requireOwner();
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const { tenant, user } = ctx;

  const member = await prisma().membership.findFirst({ where: { tenantId: tenant.id, user: { email } }, select: { id: true } });
  if (member) return { ok: false, error: "They’re already on the team." };

  const secret = randomBytes(24).toString("base64url");
  await withTenant(tenant.id, async (tx) => {
    // One live invite per email: a new one replaces the old link.
    await tx.invite.deleteMany({ where: { email, acceptedAt: null } });
    await tx.invite.create({
      data: { tenantId: tenant.id, email, role, tokenHash: hash(secret), invitedBy: user.name, expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) },
    });
  });
  await sendInviteEmail(email, tenant.name, user.name, role, `${await origin()}/invite/${tenant.id}.${secret}`);
  return { ok: true, message: `Invite sent to ${email}.` };
}

/** Send a fresh link (the old one stops working). */
export async function resendInvite(inviteId: string): Promise<TeamResult> {
  try {
    const { tenant } = await requireOwner();
    const invite = await withTenant(tenant.id, (tx) => tx.invite.findFirst({ where: { id: String(inviteId), acceptedAt: null } }));
    if (!invite) return { ok: false, error: "Invite not found" };
    return inviteMember(invite.email, invite.role);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function revokeInvite(inviteId: string): Promise<TeamResult> {
  try {
    const { tenant } = await requireOwner();
    const r = await withTenant(tenant.id, (tx) => tx.invite.deleteMany({ where: { id: String(inviteId), acceptedAt: null } }));
    return r.count ? { ok: true, message: "Invite cancelled." } : { ok: false, error: "Invite not found" };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const ownerCount = (tenantId: string) => prisma().membership.count({ where: { tenantId, role: "owner" } });

export async function changeRole(userId: string, role: Role): Promise<TeamResult> {
  if (!isRole(role)) return { ok: false, error: "Pick a role." };
  try {
    const { tenant } = await requireOwner();
    const m = await prisma().membership.findFirst({ where: { tenantId: tenant.id, userId: String(userId) }, include: { user: { select: { name: true } } } });
    if (!m) return { ok: false, error: "Not on this team" };
    if (m.role === "owner" && role !== "owner" && (await ownerCount(tenant.id)) <= 1) return { ok: false, error: "A store needs at least one owner." };
    await prisma().membership.update({ where: { id: m.id }, data: { role } });
    return { ok: true, message: `${m.user.name} is now ${role === "owner" ? "an owner" : "staff"}.` };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Owners remove anyone (except the last owner); staff can remove themselves. */
export async function removeMember(userId: string): Promise<TeamResult> {
  const ctx = await getAdminContext();
  const self = ctx.user.id === String(userId);
  if (ctx.role !== "owner" && !self) return { ok: false, error: "Only store owners can change the team." };
  const m = await prisma().membership.findFirst({ where: { tenantId: ctx.tenant.id, userId: String(userId) }, include: { user: { select: { name: true } } } });
  if (!m) return { ok: false, error: "Not on this team" };
  if (m.role === "owner" && (await ownerCount(ctx.tenant.id)) <= 1) return { ok: false, error: "A store needs at least one owner. Make someone else owner first." };
  await prisma().membership.delete({ where: { id: m.id } });
  if (self) {
    await clearActiveStoreCookie();
    redirect("/admin");
  }
  return { ok: true, message: `${m.user.name} no longer has access.` };
}

export type InviteCheck =
  | { state: "invalid" }
  | { state: "expired" | "used"; storeName: string }
  | { state: "ok"; storeName: string; email: string; role: Role; invitedBy: string };

/** Look up an invite from the link "<tenantId>.<secret>" (tenant is set before the RLS lookup). */
export async function checkInvite(token: string): Promise<InviteCheck> {
  const [tenantId, secret] = String(token ?? "").split(".");
  if (!tenantId || !secret || !/^[a-z0-9]{8,40}$/i.test(tenantId)) return { state: "invalid" };
  const tenant = await prisma().tenant.findUnique({ where: { id: tenantId }, select: { name: true } });
  if (!tenant) return { state: "invalid" };
  const invite = await withTenant(tenantId, (tx) => tx.invite.findFirst({ where: { tokenHash: hash(secret) } }));
  if (!invite) return { state: "invalid" };
  if (invite.acceptedAt) return { state: "used", storeName: tenant.name };
  if (invite.expiresAt.getTime() < Date.now()) return { state: "expired", storeName: tenant.name };
  return { state: "ok", storeName: tenant.name, email: invite.email, role: invite.role, invitedBy: invite.invitedBy };
}

/** Join the store. The signed-in, verified email must match the invite. */
export async function acceptInvite(token: string): Promise<{ error: string } | void> {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);
  const check = await checkInvite(token);
  if (check.state !== "ok") return { error: "This invite link no longer works. Ask the store owner for a new one." };
  if (session.user.email.toLowerCase() !== check.email) return { error: `This invite is for ${check.email}. Sign in with that email to accept it.` };
  if (!session.user.emailVerified) return { error: "Confirm your email first (check your inbox), then open the invite again." };

  const [tenantId, secret] = token.split(".") as [string, string];
  await withTenant(tenantId, async (tx) => {
    const invite = await tx.invite.findFirst({ where: { tokenHash: hash(secret), acceptedAt: null } });
    if (!invite) return;
    await tx.invite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });
    await tx.membership.upsert({
      where: { tenantId_userId: { tenantId, userId: session.user.id } },
      create: { tenantId, userId: session.user.id, role: invite.role },
      update: {},
    });
  });
  (await cookies()).set(ACTIVE_STORE_COOKIE, tenantId, activeStoreCookieOptions());
  redirect("/admin");
}
