-- Track automatic subdomain setup (Vercel project domain + DNS record).
ALTER TABLE "domains" ADD COLUMN "provisionedAt" TIMESTAMP(3);
ALTER TABLE "domains" ADD COLUMN "provisionError" TEXT;

-- One address, one store. The unique indexes on tenants.slug and domains.host
-- are case-sensitive, so also require lowercase: "Shop" and "shop" can never
-- both exist.
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_slug_lowercase" CHECK ("slug" = lower("slug"));
ALTER TABLE "domains" ADD CONSTRAINT "domains_host_lowercase" CHECK ("host" = lower("host"));
