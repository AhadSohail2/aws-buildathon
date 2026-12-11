-- CreateEnum
CREATE TYPE "AgentTurnStatus" AS ENUM ('running', 'replied', 'failed', 'skipped');

-- CreateTable
CREATE TABLE "agent_tool_calls" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "actorPhone" TEXT NOT NULL,
    "toolName" TEXT NOT NULL,
    "arguments" JSONB NOT NULL,
    "result" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_tool_calls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_pending_actions" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "actorPhone" TEXT NOT NULL,
    "toolName" TEXT NOT NULL,
    "arguments" JSONB NOT NULL,
    "summary" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_pending_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_turns" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "inboundMessageId" TEXT NOT NULL,
    "status" "AgentTurnStatus" NOT NULL DEFAULT 'running',
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_turns_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agent_tool_calls_tenantId_createdAt_idx" ON "agent_tool_calls"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "agent_tool_calls_sessionId_createdAt_idx" ON "agent_tool_calls"("sessionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "agent_pending_actions_sessionId_key" ON "agent_pending_actions"("sessionId");

-- CreateIndex
CREATE INDEX "agent_pending_actions_tenantId_expiresAt_idx" ON "agent_pending_actions"("tenantId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "agent_turns_inboundMessageId_key" ON "agent_turns"("inboundMessageId");

-- CreateIndex
CREATE INDEX "agent_turns_tenantId_createdAt_idx" ON "agent_turns"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "agent_turns_sessionId_createdAt_idx" ON "agent_turns"("sessionId", "createdAt");

-- AddForeignKey
ALTER TABLE "agent_tool_calls" ADD CONSTRAINT "agent_tool_calls_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "whatsapp_chat_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_pending_actions" ADD CONSTRAINT "agent_pending_actions_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "whatsapp_chat_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_turns" ADD CONSTRAINT "agent_turns_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "whatsapp_chat_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_turns" ADD CONSTRAINT "agent_turns_inboundMessageId_fkey" FOREIGN KEY ("inboundMessageId") REFERENCES "whatsapp_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security: forced, scoped by app.tenant_id (same as chats/messages).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'crackastore_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "agent_tool_calls", "agent_pending_actions", "agent_turns" TO crackastore_app;
  END IF;
END
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['agent_tool_calls', 'agent_pending_actions', 'agent_turns']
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
