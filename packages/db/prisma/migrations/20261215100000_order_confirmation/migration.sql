-- CreateEnum
CREATE TYPE "OrderSource" AS ENUM ('website', 'whatsapp');

-- CreateEnum
CREATE TYPE "OrderConfirmationStatus" AS ENUM (
  'none',
  'pending_send',
  'awaiting_reply',
  'reminded',
  'confirmed',
  'needs_admin',
  'no_reply',
  'cancelled',
  'send_failed'
);

-- CreateEnum
CREATE TYPE "ConfirmationLanguage" AS ENUM ('en', 'ur', 'roman_ur');

-- CreateEnum
CREATE TYPE "OrderConfirmationEventType" AS ENUM (
  'created',
  'sent',
  'reminder_sent',
  'inbound',
  'intent_classified',
  'address_updated',
  'status_changed',
  'escalated',
  'admin_notified',
  'send_failed'
);

-- AlterTable
ALTER TABLE "orders"
  ADD COLUMN "source" "OrderSource" NOT NULL DEFAULT 'website',
  ADD COLUMN "confirmationStatus" "OrderConfirmationStatus" NOT NULL DEFAULT 'none';

-- CreateIndex
CREATE INDEX "orders_tenantId_confirmationStatus_idx" ON "orders"("tenantId", "confirmationStatus");

-- CreateTable
CREATE TABLE "order_confirmations" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "status" "OrderConfirmationStatus" NOT NULL DEFAULT 'pending_send',
    "sessionId" TEXT,
    "lastCustomerLanguage" "ConfirmationLanguage",
    "escalationReason" TEXT,
    "needsAttention" BOOLEAN NOT NULL DEFAULT false,
    "remindAt" TIMESTAMP(3),
    "noReplyAt" TIMESTAMP(3),
    "firstMessageSentAt" TIMESTAMP(3),
    "reminderSentAt" TIMESTAMP(3),
    "lastCustomerReplyAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_confirmations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_confirmation_events" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "confirmationId" TEXT NOT NULL,
    "type" "OrderConfirmationEventType" NOT NULL,
    "intent" TEXT,
    "note" TEXT,
    "messageId" TEXT,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_confirmation_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "order_confirmations_orderId_key" ON "order_confirmations"("orderId");

-- CreateIndex
CREATE INDEX "order_confirmations_tenantId_status_idx" ON "order_confirmations"("tenantId", "status");

-- CreateIndex
CREATE INDEX "order_confirmations_tenantId_needsAttention_idx" ON "order_confirmations"("tenantId", "needsAttention");

-- CreateIndex
CREATE INDEX "order_confirmations_tenantId_remindAt_idx" ON "order_confirmations"("tenantId", "remindAt");

-- CreateIndex
CREATE INDEX "order_confirmations_tenantId_noReplyAt_idx" ON "order_confirmations"("tenantId", "noReplyAt");

-- CreateIndex
CREATE INDEX "order_confirmations_sessionId_idx" ON "order_confirmations"("sessionId");

-- CreateIndex
CREATE INDEX "order_confirmation_events_tenantId_createdAt_idx" ON "order_confirmation_events"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "order_confirmation_events_confirmationId_createdAt_idx" ON "order_confirmation_events"("confirmationId", "createdAt");

-- CreateIndex
CREATE INDEX "order_confirmation_events_messageId_idx" ON "order_confirmation_events"("messageId");

-- AddForeignKey
ALTER TABLE "order_confirmations" ADD CONSTRAINT "order_confirmations_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_confirmations" ADD CONSTRAINT "order_confirmations_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "whatsapp_chat_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_confirmation_events" ADD CONSTRAINT "order_confirmation_events_confirmationId_fkey" FOREIGN KEY ("confirmationId") REFERENCES "order_confirmations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_confirmation_events" ADD CONSTRAINT "order_confirmation_events_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "whatsapp_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security: forced, scoped by app.tenant_id (same as other store tables).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'crackastore_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "order_confirmations", "order_confirmation_events" TO crackastore_app;
  END IF;
END
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['order_confirmations', 'order_confirmation_events']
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
