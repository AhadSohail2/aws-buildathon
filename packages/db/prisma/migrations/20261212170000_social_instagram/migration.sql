-- Instagram accounts (via Facebook Pages) and posts per store.

CREATE TYPE "SocialPlatform" AS ENUM ('instagram');
CREATE TYPE "SocialAccountState" AS ENUM ('active', 'token_expired', 'disconnected', 'error');
CREATE TYPE "SocialPostStatus" AS ENUM ('draft', 'published', 'failed');

CREATE TABLE "social_accounts" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "platform" "SocialPlatform" NOT NULL DEFAULT 'instagram',
    "igUserId" TEXT,
    "pageId" TEXT,
    "pageName" TEXT,
    "username" TEXT,
    "displayName" TEXT,
    "profileImage" TEXT,
    "accessToken" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "state" "SocialAccountState" NOT NULL DEFAULT 'active',
    "connected" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "social_posts" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "productId" TEXT,
    "caption" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "status" "SocialPostStatus" NOT NULL DEFAULT 'draft',
    "platformPostId" TEXT,
    "error" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_posts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "social_accounts_tenantId_platform_key" ON "social_accounts"("tenantId", "platform");
CREATE INDEX "social_accounts_tenantId_idx" ON "social_accounts"("tenantId");
CREATE INDEX "social_posts_tenantId_createdAt_idx" ON "social_posts"("tenantId", "createdAt");

ALTER TABLE "social_posts" ADD CONSTRAINT "social_posts_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "social_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'crackastore_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "social_accounts", "social_posts" TO crackastore_app;
  END IF;
END
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['social_accounts', 'social_posts']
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
