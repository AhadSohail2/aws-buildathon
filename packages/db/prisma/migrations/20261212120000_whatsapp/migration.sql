-- CreateEnum
CREATE TYPE "WhatsAppConnectionStatus" AS ENUM ('created', 'qr', 'connecting', 'open', 'close');

-- CreateEnum
CREATE TYPE "ChatParticipantRole" AS ENUM ('admin', 'customer');

-- CreateEnum
CREATE TYPE "MessageDirection" AS ENUM ('inbound', 'outbound');

-- CreateTable
CREATE TABLE "whatsapp_instances" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "instanceName" TEXT NOT NULL,
    "evolutionInstanceId" TEXT,
    "status" "WhatsAppConnectionStatus" NOT NULL DEFAULT 'created',
    "connectedPhone" TEXT,
    "adminPhone" TEXT NOT NULL,
    "qrCodeBase64" TEXT,
    "lastConnectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_instances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_chat_sessions" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "instanceId" TEXT NOT NULL,
    "remoteJid" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "participantRole" "ChatParticipantRole" NOT NULL,
    "displayName" TEXT,
    "lastMessageAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_chat_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_messages" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "direction" "MessageDirection" NOT NULL,
    "messageType" TEXT NOT NULL DEFAULT 'text',
    "body" TEXT,
    "evolutionMessageId" TEXT,
    "fromMe" BOOLEAN NOT NULL DEFAULT false,
    "rawPayload" JSONB,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_instances_tenantId_key" ON "whatsapp_instances"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_instances_instanceName_key" ON "whatsapp_instances"("instanceName");

-- CreateIndex
CREATE INDEX "whatsapp_instances_status_idx" ON "whatsapp_instances"("status");

-- CreateIndex
CREATE INDEX "whatsapp_chat_sessions_tenantId_lastMessageAt_idx" ON "whatsapp_chat_sessions"("tenantId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "whatsapp_chat_sessions_tenantId_participantRole_idx" ON "whatsapp_chat_sessions"("tenantId", "participantRole");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_chat_sessions_instanceId_remoteJid_key" ON "whatsapp_chat_sessions"("instanceId", "remoteJid");

-- CreateIndex
CREATE INDEX "whatsapp_messages_sessionId_createdAt_idx" ON "whatsapp_messages"("sessionId", "createdAt");

-- CreateIndex
CREATE INDEX "whatsapp_messages_tenantId_createdAt_idx" ON "whatsapp_messages"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_messages_tenantId_evolutionMessageId_key" ON "whatsapp_messages"("tenantId", "evolutionMessageId");

-- AddForeignKey
ALTER TABLE "whatsapp_instances" ADD CONSTRAINT "whatsapp_instances_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_chat_sessions" ADD CONSTRAINT "whatsapp_chat_sessions_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "whatsapp_instances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_messages" ADD CONSTRAINT "whatsapp_messages_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "whatsapp_chat_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Row-level security (see 20261130230100_rls). Chats and messages are tenant
-- data like every other store table: forced RLS, scoped by app.tenant_id.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'crackastore_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "whatsapp_instances", "whatsapp_chat_sessions", "whatsapp_messages" TO crackastore_app;
  END IF;
END
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['whatsapp_chat_sessions', 'whatsapp_messages']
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

-- Instances hold the QR code that links a WhatsApp account, so the app role
-- only sees its own store's row. RLS is enabled but not forced: the table
-- owner (migrations, and the lookup function below) can still read it.
ALTER TABLE "whatsapp_instances" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "whatsapp_instances";
CREATE POLICY tenant_isolation ON "whatsapp_instances"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));

-- Evolution webhooks only name the instance. This returns its store id (and
-- nothing else) so the handler can then work inside withTenant().
CREATE OR REPLACE FUNCTION whatsapp_instance_tenant(instance_name text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
  SELECT "tenantId" FROM "whatsapp_instances" WHERE "instanceName" = instance_name
$fn$;

REVOKE ALL ON FUNCTION whatsapp_instance_tenant(text) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'crackastore_app') THEN
    GRANT EXECUTE ON FUNCTION whatsapp_instance_tenant(text) TO crackastore_app;
  END IF;
END
$$;
