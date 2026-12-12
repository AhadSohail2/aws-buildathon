-- Scheduled Instagram posts (AI-generated captions, worker publishes when due).

ALTER TYPE "SocialPostStatus" ADD VALUE 'scheduled';

ALTER TABLE "social_posts" ADD COLUMN IF NOT EXISTS "scheduledFor" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "social_posts_status_scheduledFor_idx" ON "social_posts"("status", "scheduledFor");
