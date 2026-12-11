-- CreateEnum
CREATE TYPE "SupplierLanguage" AS ENUM ('urdu', 'roman_urdu', 'english');

-- CreateEnum
CREATE TYPE "RfqStatus" AS ENUM ('draft', 'awaiting_approval', 'sent', 'collecting', 'negotiating', 'ready_for_decision', 'ordered', 'cancelled');

-- CreateEnum
CREATE TYPE "RfqCreatedBy" AS ENUM ('owner', 'low_stock', 'agent');

-- CreateEnum
CREATE TYPE "RfqSupplierStatus" AS ENUM ('pending', 'requested', 'clarifying', 'quoted', 'negotiating', 'final', 'declined', 'no_reply', 'flagged');

-- CreateEnum
CREATE TYPE "QuoteStatus" AS ENUM ('received', 'countered', 'final', 'declined', 'expired');

-- CreateEnum
CREATE TYPE "PurchaseOrderStatus" AS ENUM ('awaiting_approval', 'approved', 'sent', 'confirmed_by_supplier', 'shipped', 'received', 'cancelled');

-- CreateEnum
CREATE TYPE "SupplyApprovalType" AS ENUM ('send_rfq', 'place_order');

-- CreateEnum
CREATE TYPE "SupplyApprovalStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "SupplyActor" AS ENUM ('owner', 'agent', 'system');

-- CreateEnum
CREATE TYPE "SupplyEventSource" AS ENUM ('dashboard', 'api', 'mcp', 'gateway', 'store', 'cron', 'system');

-- CreateEnum
CREATE TYPE "OutboundMessageStatus" AS ENUM ('sent', 'simulated', 'failed');

-- AlterTable
ALTER TABLE "whatsapp_chat_sessions" ADD COLUMN     "routeApp" TEXT,
ADD COLUMN     "routeContext" JSONB,
ADD COLUMN     "routedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "supply_settings" (
    "tenantId" TEXT NOT NULL,
    "storeIntegration" BOOLEAN NOT NULL DEFAULT false,
    "quoteWindowMinutes" INTEGER NOT NULL DEFAULT 120,
    "deliveryCity" TEXT NOT NULL DEFAULT 'Lahore',
    "deliveryAddress" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supply_settings_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "supply_products" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "variant" TEXT NOT NULL DEFAULT '',
    "sku" TEXT,
    "unit" TEXT NOT NULL DEFAULT 'pcs',
    "stock" INTEGER NOT NULL DEFAULT 0,
    "lowStockAt" INTEGER NOT NULL DEFAULT 10,
    "reorderQty" INTEGER,
    "targetPrice" INTEGER,
    "maxPrice" INTEGER,
    "storeProductId" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supply_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suppliers" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "language" "SupplierLanguage" NOT NULL DEFAULT 'roman_urdu',
    "notes" TEXT NOT NULL DEFAULT '',
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_products" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "lastPrice" INTEGER,
    "minOrderQty" INTEGER,
    "leadTimeDays" INTEGER,

    CONSTRAINT "supplier_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfqs" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "productId" TEXT NOT NULL,
    "variant" TEXT NOT NULL DEFAULT '',
    "quantity" INTEGER NOT NULL,
    "neededBy" TIMESTAMP(3) NOT NULL,
    "targetPrice" INTEGER NOT NULL,
    "maxPrice" INTEGER NOT NULL,
    "maxRounds" INTEGER NOT NULL DEFAULT 2,
    "status" "RfqStatus" NOT NULL DEFAULT 'draft',
    "deadline" TIMESTAMP(3),
    "deliveryCity" TEXT NOT NULL DEFAULT '',
    "createdBy" "RfqCreatedBy" NOT NULL DEFAULT 'owner',
    "sentAt" TIMESTAMP(3),
    "readyAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rfqs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfq_suppliers" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "rfqId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "status" "RfqSupplierStatus" NOT NULL DEFAULT 'pending',
    "round" INTEGER NOT NULL DEFAULT 0,
    "clarificationsAsked" INTEGER NOT NULL DEFAULT 0,
    "flagReason" TEXT,
    "lastInboundAt" TIMESTAMP(3),
    "lastOutboundAt" TIMESTAMP(3),

    CONSTRAINT "rfq_suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotes" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "rfqId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "round" INTEGER NOT NULL DEFAULT 0,
    "unitPrice" INTEGER,
    "quantity" INTEGER,
    "deliveryDays" INTEGER,
    "deliveryCost" INTEGER,
    "paymentTerms" TEXT,
    "isFinalOffer" BOOLEAN NOT NULL DEFAULT false,
    "rawMessage" TEXT NOT NULL,
    "parsedConfidence" DOUBLE PRECISION NOT NULL,
    "inboundMessageId" TEXT,
    "status" "QuoteStatus" NOT NULL DEFAULT 'received',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_orders" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "rfqId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "unitPrice" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "deliveryCost" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL,
    "status" "PurchaseOrderStatus" NOT NULL DEFAULT 'awaiting_approval',
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "shippedAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3),
    "stockSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supply_approvals" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "type" "SupplyApprovalType" NOT NULL,
    "refId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "status" "SupplyApprovalStatus" NOT NULL DEFAULT 'pending',
    "requestedBy" "SupplyActor" NOT NULL DEFAULT 'owner',
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supply_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supply_events" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "rfqId" TEXT,
    "orderId" TEXT,
    "supplierId" TEXT,
    "kind" TEXT NOT NULL,
    "source" "SupplyEventSource" NOT NULL,
    "message" TEXT NOT NULL,
    "data" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supply_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supply_inbound_messages" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "fromPhone" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "context" JSONB,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "processedAt" TIMESTAMP(3),
    "outcome" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supply_inbound_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supply_outbound_messages" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "toPhone" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "buttons" JSONB,
    "flow" TEXT NOT NULL,
    "refId" TEXT,
    "supplierId" TEXT,
    "status" "OutboundMessageStatus" NOT NULL,
    "gatewayMessageId" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supply_outbound_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_keys" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "scopes" TEXT[] DEFAULT ARRAY['supply']::TEXT[],
    "createdBy" TEXT,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "supply_products_tenantId_name_idx" ON "supply_products"("tenantId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "supply_products_tenantId_storeProductId_key" ON "supply_products"("tenantId", "storeProductId");

-- CreateIndex
CREATE INDEX "suppliers_tenantId_city_idx" ON "suppliers"("tenantId", "city");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_tenantId_phone_key" ON "suppliers"("tenantId", "phone");

-- CreateIndex
CREATE INDEX "supplier_products_tenantId_productId_idx" ON "supplier_products"("tenantId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_products_supplierId_productId_key" ON "supplier_products"("supplierId", "productId");

-- CreateIndex
CREATE INDEX "rfqs_tenantId_status_idx" ON "rfqs"("tenantId", "status");

-- CreateIndex
CREATE INDEX "rfqs_status_deadline_idx" ON "rfqs"("status", "deadline");

-- CreateIndex
CREATE UNIQUE INDEX "rfqs_tenantId_number_key" ON "rfqs"("tenantId", "number");

-- CreateIndex
CREATE INDEX "rfq_suppliers_tenantId_supplierId_idx" ON "rfq_suppliers"("tenantId", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "rfq_suppliers_rfqId_supplierId_key" ON "rfq_suppliers"("rfqId", "supplierId");

-- CreateIndex
CREATE INDEX "quotes_rfqId_supplierId_round_idx" ON "quotes"("rfqId", "supplierId", "round");

-- CreateIndex
CREATE UNIQUE INDEX "quotes_tenantId_inboundMessageId_key" ON "quotes"("tenantId", "inboundMessageId");

-- CreateIndex
CREATE INDEX "purchase_orders_tenantId_status_idx" ON "purchase_orders"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_tenantId_number_key" ON "purchase_orders"("tenantId", "number");

-- CreateIndex
CREATE INDEX "supply_approvals_tenantId_status_idx" ON "supply_approvals"("tenantId", "status");

-- CreateIndex
CREATE INDEX "supply_approvals_tenantId_refId_idx" ON "supply_approvals"("tenantId", "refId");

-- CreateIndex
CREATE INDEX "supply_events_tenantId_rfqId_createdAt_idx" ON "supply_events"("tenantId", "rfqId", "createdAt");

-- CreateIndex
CREATE INDEX "supply_events_tenantId_orderId_createdAt_idx" ON "supply_events"("tenantId", "orderId", "createdAt");

-- CreateIndex
CREATE INDEX "supply_events_tenantId_createdAt_idx" ON "supply_events"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "supply_inbound_messages_tenantId_messageId_key" ON "supply_inbound_messages"("tenantId", "messageId");

-- CreateIndex
CREATE INDEX "supply_outbound_messages_tenantId_refId_createdAt_idx" ON "supply_outbound_messages"("tenantId", "refId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "api_keys_keyHash_key" ON "api_keys"("keyHash");

-- CreateIndex
CREATE INDEX "api_keys_tenantId_idx" ON "api_keys"("tenantId");

-- AddForeignKey
ALTER TABLE "supply_settings" ADD CONSTRAINT "supply_settings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supply_products" ADD CONSTRAINT "supply_products_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supply_products" ADD CONSTRAINT "supply_products_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_productId_fkey" FOREIGN KEY ("productId") REFERENCES "supply_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfqs" ADD CONSTRAINT "rfqs_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfqs" ADD CONSTRAINT "rfqs_productId_fkey" FOREIGN KEY ("productId") REFERENCES "supply_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_suppliers" ADD CONSTRAINT "rfq_suppliers_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_suppliers" ADD CONSTRAINT "rfq_suppliers_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "quotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supply_approvals" ADD CONSTRAINT "supply_approvals_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supply_events" ADD CONSTRAINT "supply_events_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ─── Access for the app role ───────────────────────────────────────────────
DO $$
DECLARE
  t text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'crackastore_app') THEN
    FOREACH t IN ARRAY ARRAY[
      'supply_settings', 'supply_products', 'suppliers', 'supplier_products',
      'rfqs', 'rfq_suppliers', 'quotes', 'purchase_orders', 'supply_approvals',
      'supply_events', 'supply_inbound_messages', 'supply_outbound_messages',
      'api_keys'
    ]
    LOOP
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO crackastore_app', t);
    END LOOP;
  END IF;
END
$$;

-- ─── Row-level security: each merchant sees only its own rows ──────────────
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'supply_settings', 'supply_products', 'suppliers', 'supplier_products',
    'rfq_suppliers', 'quotes', 'purchase_orders', 'supply_approvals',
    'supply_events', 'supply_inbound_messages', 'supply_outbound_messages'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING ("tenantId" = current_setting(''app.tenant_id'', true))
         WITH CHECK ("tenantId" = current_setting(''app.tenant_id'', true))',
      t
    );
  END LOOP;
END
$$;

-- rfqs and api_keys: the same policy, enabled but not forced, so the two
-- lookup functions below (run as the table owner) can see across merchants.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['rfqs', 'api_keys']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING ("tenantId" = current_setting(''app.tenant_id'', true))
         WITH CHECK ("tenantId" = current_setting(''app.tenant_id'', true))',
      t
    );
  END LOOP;
END
$$;

-- An MCP / API request carries only a key. This returns the merchant and key
-- id for an active key's hash (and nothing else), so the request can then
-- work inside withTenant().
CREATE OR REPLACE FUNCTION api_key_tenant(key_hash text)
RETURNS TABLE (tenant_id text, key_id text, scopes text[])
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
  SELECT "tenantId", "id", "scopes" FROM "api_keys"
  WHERE "keyHash" = key_hash AND "revokedAt" IS NULL
$fn$;

-- The expiry job runs without a merchant. This lists only the merchants
-- whose quote deadline has passed; the job then works inside withTenant().
CREATE OR REPLACE FUNCTION supply_tenants_with_due_rfqs()
RETURNS SETOF text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
  SELECT DISTINCT "tenantId" FROM "rfqs"
  WHERE "status" IN ('sent', 'collecting', 'negotiating') AND "deadline" <= now()
$fn$;

REVOKE ALL ON FUNCTION api_key_tenant(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION supply_tenants_with_due_rfqs() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'crackastore_app') THEN
    GRANT EXECUTE ON FUNCTION api_key_tenant(text) TO crackastore_app;
    GRANT EXECUTE ON FUNCTION supply_tenants_with_due_rfqs() TO crackastore_app;
  END IF;
END
$$;
