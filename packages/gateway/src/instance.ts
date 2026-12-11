import { withTenant } from "@crackastore/db";

/** Load the WhatsApp instance for a store (RLS-scoped). */
export async function getStoreInstance(tenantId: string) {
  return withTenant(tenantId, (tx) =>
    tx.whatsAppInstance.findUnique({ where: { tenantId } }),
  );
}
