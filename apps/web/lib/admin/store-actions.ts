"use server";

import { prisma, withTenant } from "@crackastore/db";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { platformHost } from "../config";
import { activeStoreCookieOptions } from "@crackastore/auth";
import { ACTIVE_STORE_COOKIE, getAdminContext, getSession } from "../data/tenant";
import { toJson } from "../data/json";
import { CLASSIC_THEME, starterHomePage } from "../storefront/templates";

const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/;
const RESERVED = new Set(["app", "www", "admin", "api", "stores", "mail", "help", "status", "kaarobar", "crackastore", "static", "cdn"]);

export interface CreateStoreState {
  errors?: Partial<Record<"name" | "slug" | "form", string>>;
}

export async function createStore(_prev: CreateStoreState, form: FormData): Promise<CreateStoreState> {
  const session = await getSession();
  if (!session) redirect("/login");

  const name = String(form.get("name") ?? "").trim();
  const slug = String(form.get("slug") ?? "").trim().toLowerCase();
  const errors: NonNullable<CreateStoreState["errors"]> = {};
  if (name.length < 2 || name.length > 60) errors.name = "Give your store a name (2–60 characters).";
  if (!SLUG.test(slug)) errors.slug = "Use 3–30 lowercase letters, numbers or dashes.";
  else if (RESERVED.has(slug)) errors.slug = "That address is reserved. Try another.";
  if (Object.keys(errors).length) return { errors };

  const db = prisma();
  if (await db.tenant.findUnique({ where: { slug }, select: { id: true } })) {
    return { errors: { slug: "That address is taken. Try another." } };
  }

  const tenant = await db.tenant.create({
    data: {
      slug, name, brand: name.split(" ")[0] ?? name, theme: toJson(CLASSIC_THEME),
      domains: { create: { host: platformHost(slug), kind: "platform", status: "live", verifiedAt: new Date() } },
      memberships: { create: { userId: session.user.id, role: "owner" } },
    },
  });
  await withTenant(tenant.id, async (tx) => {
    await tx.storePage.create({ data: { tenantId: tenant.id, slug: "home", title: "Home page", blocks: toJson(starterHomePage(name)), publishedBlocks: toJson(starterHomePage(name)), publishedAt: new Date() } });
    await tx.courierAccount.createMany({
      data: (["postex", "tcs", "leopards", "trax"] as const).map((courier) => ({ tenantId: tenant.id, courier })),
    });
  });

  (await cookies()).set(ACTIVE_STORE_COOKIE, tenant.id, activeStoreCookieOptions());
  redirect("/admin/get-started");
}

/** Switch the store the admin is working on (must be a member). */
export async function switchStore(tenantId: string): Promise<void> {
  const ctx = await getAdminContext();
  if (!ctx.stores.some((s) => s.id === tenantId)) throw new Error("Not a member of that store");
  (await cookies()).set(ACTIVE_STORE_COOKIE, tenantId, activeStoreCookieOptions());
  redirect("/admin");
}
