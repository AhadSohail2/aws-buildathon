import { prisma, type Store, type User } from "@wapas/database";

export type UserStore = {
  user: User;
  store: Store;
};

/** Derive a URL-safe slug from an email local-part + domain. */
export function slugFromEmail(email: string): string {
  const normalized = email.trim().toLowerCase();
  const [local, domain = "store"] = normalized.split("@");
  const base = `${local}-${domain.split(".")[0] ?? "store"}`
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  return base.length > 0 ? base : "store";
}

/**
 * Upsert the signed-in user and ensure they have exactly one Store
 * (one platform per user). Used by WhatsApp APIs.
 */
export async function ensureUserStore(email: string): Promise<UserStore> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) {
    throw new Error("Email is required to resolve store");
  }

  const user = await prisma.user.upsert({
    where: { email: normalizedEmail },
    create: {
      email: normalizedEmail,
      name: normalizedEmail.split("@")[0] ?? normalizedEmail,
    },
    update: {},
  });

  const existing = await prisma.store.findUnique({
    where: { ownerId: user.id },
  });

  if (existing) {
    return { user, store: existing };
  }

  const slug = await uniqueStoreSlug(slugFromEmail(normalizedEmail));
  const store = await prisma.store.create({
    data: {
      name: "My Store",
      slug,
      ownerId: user.id,
    },
  });

  return { user, store };
}

async function uniqueStoreSlug(base: string): Promise<string> {
  let candidate = base;
  let suffix = 0;

  while (await prisma.store.findUnique({ where: { slug: candidate } })) {
    suffix += 1;
    candidate = `${base}-${suffix}`.slice(0, 60);
  }

  return candidate;
}
