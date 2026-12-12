import { prisma } from "@crackastore/db";

/** Karobar owner user id for this store (tenant). Social Sync rows use the same id. */
export async function resolveStoreOwnerUserId(storeId: string): Promise<string | null> {
  const membership = await prisma().membership.findFirst({
    where: { tenantId: storeId, role: "owner" },
    orderBy: { createdAt: "asc" },
    select: { userId: true },
  });
  return membership?.userId ?? null;
}
