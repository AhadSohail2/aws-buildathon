-- Remove Instagram Graph tables (admin /admin/social). Storefront social links are unchanged.

DROP TABLE IF EXISTS "social_posts";
DROP TABLE IF EXISTS "social_accounts";

DROP TYPE IF EXISTS "SocialPostStatus";
DROP TYPE IF EXISTS "SocialAccountState";
DROP TYPE IF EXISTS "SocialPlatform";
