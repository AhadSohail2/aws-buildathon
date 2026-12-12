-- CreateEnum
CREATE TYPE "CustomerOrderDraftPhase" AS ENUM ('collecting', 'awaiting_confirm', 'placed', 'cancelled');

-- CreateEnum
CREATE TYPE "CustomerOrderPendingSlot" AS ENUM ('product', 'variant', 'qty', 'more_items', 'reuse_details', 'name', 'city', 'address', 'confirm');

-- CreateTable
CREATE TABLE "customer_order_drafts" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "phase" "CustomerOrderDraftPhase" NOT NULL DEFAULT 'collecting',
    "language" "ConfirmationLanguage",
    "lines" JSONB NOT NULL DEFAULT '[]',
    "pendingProductId" TEXT,
    "customerName" TEXT,
    "cityInput" TEXT,
    "cityMatch" TEXT,
    "address" TEXT,
    "pendingSlot" "CustomerOrderPendingSlot" NOT NULL DEFAULT 'product',
    "orderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_order_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customer_order_drafts_sessionId_key" ON "customer_order_drafts"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "customer_order_drafts_orderId_key" ON "customer_order_drafts"("orderId");

-- CreateIndex
CREATE INDEX "customer_order_drafts_tenantId_updatedAt_idx" ON "customer_order_drafts"("tenantId", "updatedAt");

-- CreateIndex
CREATE INDEX "customer_order_drafts_tenantId_phase_idx" ON "customer_order_drafts"("tenantId", "phase");

-- AddForeignKey
ALTER TABLE "customer_order_drafts" ADD CONSTRAINT "customer_order_drafts_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "whatsapp_chat_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_order_drafts" ADD CONSTRAINT "customer_order_drafts_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security: forced, scoped by app.tenant_id (same as chats/agent audit).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'crackastore_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "customer_order_drafts" TO crackastore_app;
  END IF;
END
$$;

DO $$
BEGIN
  ALTER TABLE "customer_order_drafts" ENABLE ROW LEVEL SECURITY;
  ALTER TABLE "customer_order_drafts" FORCE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation ON "customer_order_drafts";
  CREATE POLICY tenant_isolation ON "customer_order_drafts"
    USING ("tenantId" = current_setting('app.tenant_id', true))
    WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
END
$$;
