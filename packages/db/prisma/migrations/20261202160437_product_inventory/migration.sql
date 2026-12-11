-- CreateEnum
CREATE TYPE "InventoryReason" AS ENUM ('received', 'correction', 'damaged', 'returned', 'sold', 'cancelled', 'imported');

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "barcode" TEXT,
ADD COLUMN     "seoDescription" TEXT,
ADD COLUMN     "seoTitle" TEXT;

-- CreateTable
CREATE TABLE "inventory_events" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "stockAfter" INTEGER NOT NULL,
    "reason" "InventoryReason" NOT NULL,
    "note" TEXT,
    "actor" TEXT,
    "orderNumber" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "inventory_events_tenantId_productId_createdAt_idx" ON "inventory_events"("tenantId", "productId", "createdAt");

-- AddForeignKey
ALTER TABLE "inventory_events" ADD CONSTRAINT "inventory_events_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security: inventory history is per store, like every tenant table.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'crackastore_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "inventory_events" TO crackastore_app;
  END IF;
END
$$;
ALTER TABLE "inventory_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "inventory_events" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "inventory_events";
CREATE POLICY tenant_isolation ON "inventory_events"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
