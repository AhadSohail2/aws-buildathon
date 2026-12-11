import "server-only";

import { ACTIVE_STORE_COOKIE, getSession } from "@crackastore/auth";
import { prisma, withTenant } from "@crackastore/db";
import type { StoreTheme } from "@crackastore/ui";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { platformHost } from "../config";
import { createPrismaRepository } from "./prisma-repository";
import type { Repository } from "./repository";
import type { Tenant } from "./types";

// Shared with the other apps, so they see the same signed-in merchant and store.
export { ACTIVE_STORE_COOKIE, getSession };


/** Normalise a Host header / [host] segment: lowercase, no port, no trailing dot. */
export function normaliseHost(raw: string): string {
  return decodeURIComponent(raw).trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

type TenantRow = {
  id: string; slug: string; name: string; brand: string; theme: unknown; planName: string; ordersLimit: number;
  deliveryFee: number; freeDeliveryOver: number; domains: Array<{ host: string; kind: string }>;
  whatsapp: string | null; currency: string; language: string; minOrder: number; codLimit: number; notifyNewOrder: boolean; notifyDailySummary: boolean;
};

function toTenant(t: TenantRow, ordersUsed = 0): Tenant {
  const platform = t.domains.find((d) => d.kind === "platform")?.host ?? platformHost(t.slug);
  return {
    id: t.id, slug: t.slug, name: t.name, host: platform, brand: t.brand, theme: t.theme as StoreTheme,
    plan: { name: t.planName, ordersUsed, ordersLimit: t.ordersLimit },
    delivery: { fee: t.deliveryFee, freeOver: t.freeDeliveryOver },
    settings: {
      whatsapp: t.whatsapp, currency: t.currency === "AED" || t.currency === "SAR" ? t.currency : "PKR",
      language: t.language === "ur" ? "ur" : "en",
      minOrder: t.minOrder, codLimit: t.codLimit, notifyNewOrder: t.notifyNewOrder, notifyDailySummary: t.notifyDailySummary,
    },
  };
}

const tenantInclude = { domains: { select: { host: true, kind: true } } } as const;

/**
 * Resolve a storefront host. Platform subdomains and *verified* custom domains
 * resolve; in development `<slug>.localhost` maps to the store with that slug.
 */
export async function getTenantByHost(rawHost: string): Promise<Tenant | null> {
  const host = normaliseHost(rawHost);
  const db = prisma();
  if (host.endsWith(".localhost")) {
    const slug = host.slice(0, -".localhost".length);
    const t = await db.tenant.findUnique({ where: { slug }, include: tenantInclude });
    return t ? toTenant(t) : null;
  }
  const domain = await db.domain.findUnique({ where: { host }, include: { tenant: { include: tenantInclude } } });
  if (!domain || domain.status !== "live") return null;
  return toTenant(domain.tenant);
}

export function repositoryFor(tenant: Tenant): Repository {
  return createPrismaRepository(tenant);
}

export interface AdminContext {
  user: { id: string; name: string; firstName: string; email: string; emailVerified: boolean };
  tenant: Tenant;
  /** The signed-in user's role in this store; only owners manage the team. */
  role: "owner" | "staff";
  stores: Array<{ id: string; name: string; host: string }>;
  repo: Repository;
}

/**
 * The signed-in merchant and the store they're working on. Redirects to
 * /login without a session and to /start when they have no store yet.
 * Memoised per request.
 */
export const getAdminContext = cache(async (): Promise<AdminContext> => {
  const session = await getSession();
  if (!session) redirect("/login");

  const memberships = await prisma().membership.findMany({
    where: { userId: session.user.id },
    include: { tenant: { include: tenantInclude } },
    orderBy: { createdAt: "asc" },
  });
  if (memberships.length === 0) redirect("/start");

  const chosen = (await cookies()).get(ACTIVE_STORE_COOKIE)?.value;
  const active = memberships.find((m) => m.tenantId === chosen) ?? memberships[0]!;

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const ordersUsed = await withTenant(active.tenantId, (tx) => tx.order.count({ where: { placedAt: { gte: monthStart } } }));

  const tenant = toTenant(active.tenant, ordersUsed);
  return {
    user: {
      id: session.user.id, name: session.user.name, firstName: session.user.name.split(" ")[0] ?? session.user.name,
      email: session.user.email, emailVerified: session.user.emailVerified,
    },
    tenant,
    role: active.role,
    stores: memberships.map((m) => ({ id: m.tenantId, name: m.tenant.name, host: toTenant(m.tenant).host })),
    repo: repositoryFor(tenant),
  };
});

export async function adminRepository(): Promise<Repository> {
  return (await getAdminContext()).repo;
}

export async function getAdminUser() {
  return (await getAdminContext()).user;
}

/** Public URL of a store, for links from the admin. */
export function storeUrl(tenant: Pick<Tenant, "slug" | "host">, path = ""): string {
  const app = process.env.APP_HOST ?? "localhost:3000";
  if (app.startsWith("localhost")) return `http://${tenant.slug}.${app}${path}`;
  return `https://${tenant.host}${path}`;
}
