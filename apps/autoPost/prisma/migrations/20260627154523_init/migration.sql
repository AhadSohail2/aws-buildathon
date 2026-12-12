-- CreateEnum
CREATE TYPE "Platform" AS ENUM ('LINKEDIN', 'INSTAGRAM', 'FACEBOOK', 'TWITTER', 'TIKTOK');

-- CreateEnum
CREATE TYPE "PostStatus" AS ENUM ('DRAFT', 'GENERATED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'UPLOADED', 'FAILED', 'DELETED');

-- CreateEnum
CREATE TYPE "ApprovalMode" AS ENUM ('AUTO_UPLOAD', 'NOTIFY_AND_WAIT', 'DRAFT_ONLY');

-- CreateEnum
CREATE TYPE "GenerationReason" AS ENUM ('MISSED_POST', 'MANUAL_GENERATION', 'CONTENT_PLAN', 'REGENERATION');

-- CreateEnum
CREATE TYPE "FeedbackType" AS ENUM ('WRONG_TONE', 'WRONG_TOPIC', 'BAD_IMAGE', 'TOO_GENERIC', 'NOT_MY_BRAND', 'OTHER');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET', 'APPROVAL_REQUIRED', 'POST_UPLOADED', 'UPLOAD_FAILED', 'ACCOUNT_RECONNECT', 'DRAFT_CREATED');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('PENDING', 'GENERATED', 'POSTED', 'COMPLETED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "AccountState" AS ENUM ('ACTIVE', 'TOKEN_EXPIRED', 'DISCONNECTED', 'ERROR');

-- CreateEnum
CREATE TYPE "AgentAction" AS ENUM ('NONE', 'DETECTED_EXISTING', 'GENERATED', 'AUTO_POSTED', 'NOTIFY_SENT', 'DRAFT_SENT', 'SKIPPED', 'FAILED');

-- CreateEnum
CREATE TYPE "ApprovalAction" AS ENUM ('APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "TrackedPostSource" AS ENUM ('MANUAL', 'AGENT');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT,
    "name" TEXT,
    "emailVerified" BOOLEAN,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_profiles" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "brandName" TEXT,
    "brandDescription" TEXT,
    "niche" TEXT,
    "globalTone" TEXT,
    "logoUrl" TEXT,
    "primaryColor" TEXT,
    "secondaryColor" TEXT,
    "visualStyle" TEXT,
    "colorConfidence" TEXT,
    "contentStyles" JSONB,
    "aiSummary" TEXT,
    "onboardingStep" INTEGER NOT NULL DEFAULT 1,
    "onboardingBranch" TEXT,
    "isFinalized" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brand_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "connected_accounts" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "platform" "Platform" NOT NULL,
    "platformUserId" TEXT,
    "username" TEXT,
    "displayName" TEXT,
    "profileImage" TEXT,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "isConnected" BOOLEAN NOT NULL DEFAULT true,
    "accountState" "AccountState" NOT NULL DEFAULT 'ACTIVE',
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "connected_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_brand_analyses" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "inferredTone" TEXT,
    "audienceType" TEXT,
    "visualStyle" TEXT,
    "captionStyle" TEXT,
    "averageCaptionLength" INTEGER,
    "averageHashtagCount" INTEGER,
    "postingFrequency" TEXT,
    "ctaStyle" TEXT,
    "contentPillars" JSONB,
    "commonHashtags" JSONB,
    "colorPalette" JSONB,
    "brandColors" JSONB,
    "colorConfidence" TEXT,
    "colorAnalysisNote" TEXT,
    "designElements" JSONB,
    "feedGridUrl" TEXT,
    "analysisSummary" TEXT,
    "rawAnalysis" JSONB,
    "userOverrideTone" TEXT,
    "userOverrideStyle" TEXT,
    "lastAnalyzedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_brand_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_schedules" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "scheduledTime" TEXT NOT NULL,
    "timezone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_settings" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "approvalMode" "ApprovalMode" NOT NULL,
    "autoGenerateEnabled" BOOLEAN NOT NULL DEFAULT false,
    "waitDurationMinutes" INTEGER DEFAULT 120,
    "notificationEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_plans" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "title" TEXT,
    "durationDays" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_plan_items" (
    "id" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "topic" TEXT,
    "goal" TEXT,
    "description" TEXT,
    "contentType" TEXT,
    "suggestedCTA" TEXT,
    "scheduledDate" DATE,
    "status" "PlanStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_plan_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generated_posts" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "planItemId" UUID,
    "status" "PostStatus" NOT NULL,
    "generationReason" "GenerationReason" NOT NULL,
    "title" TEXT,
    "caption" TEXT,
    "description" TEXT,
    "hashtags" JSONB,
    "cta" TEXT,
    "imageUrl" TEXT,
    "imagePrompt" TEXT,
    "imageStyle" TEXT,
    "imageProvider" TEXT,
    "platformPostId" TEXT,
    "scheduledFor" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "approvalSentAt" TIMESTAMP(3),
    "approvalExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "generated_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generated_post_metadata" (
    "id" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "provider" TEXT,
    "model" TEXT,
    "tokensUsed" INTEGER,
    "latencyMs" INTEGER,
    "brandConfidenceScore" DOUBLE PRECISION,
    "generationExplanation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "generated_post_metadata_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generation_histories" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "postId" UUID,
    "provider" TEXT,
    "model" TEXT,
    "prompt" TEXT,
    "response" TEXT,
    "tokensUsed" INTEGER,
    "latencyMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "generation_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "post_feedback" (
    "id" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "feedbackType" "FeedbackType" NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "post_edits" (
    "id" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "originalCaption" TEXT,
    "editedCaption" TEXT,
    "originalHashtags" JSONB,
    "editedHashtags" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_edits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_memories" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "accountId" UUID,
    "memoryType" TEXT,
    "memoryValue" TEXT,
    "confidence" DOUBLE PRECISION,
    "source" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_memories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "miss_events" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "scheduleId" UUID NOT NULL,
    "status" TEXT,
    "missedAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "miss_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT,
    "message" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_metrics" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "totalPosts" INTEGER,
    "aiPosts" INTEGER,
    "manualPosts" INTEGER,
    "currentStreak" INTEGER,
    "lastPostAt" TIMESTAMP(3),
    "nextScheduledPost" TIMESTAMP(3),
    "pendingApprovals" INTEGER,
    "recordedAt" TIMESTAMP(3),

    CONSTRAINT "platform_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "uploaded_media" (
    "id" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "url" TEXT,
    "mimeType" TEXT,
    "size" BIGINT,
    "provider" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "uploaded_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_jobs" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "status" TEXT,
    "errorMessage" TEXT,

    CONSTRAINT "refresh_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_logs" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "email" TEXT,
    "subject" TEXT,
    "status" TEXT,
    "provider" TEXT,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" UUID NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verifications" (
    "id" UUID NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analysis_jobs" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "analysis_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_tokens" (
    "id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "postId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "actionTaken" "ApprovalAction",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_run_logs" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "runAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actionTaken" "AgentAction" NOT NULL DEFAULT 'NONE',
    "skipReason" TEXT,
    "postId" UUID,
    "detail" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_run_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tracked_posts" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "platformPostId" TEXT,
    "source" "TrackedPostSource" NOT NULL,
    "postedAt" TIMESTAMP(3) NOT NULL,
    "generatedPostId" UUID,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tracked_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "posting_streaks" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "lastPostedDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "posting_streaks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "brand_profiles_userId_key" ON "brand_profiles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "account_brand_analyses_accountId_key" ON "account_brand_analyses"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "account_settings_accountId_key" ON "account_settings"("accountId");

-- CreateIndex
CREATE INDEX "content_plan_items_planId_idx" ON "content_plan_items"("planId");

-- CreateIndex
CREATE INDEX "content_plan_items_scheduledDate_idx" ON "content_plan_items"("scheduledDate");

-- CreateIndex
CREATE INDEX "content_plan_items_status_idx" ON "content_plan_items"("status");

-- CreateIndex
CREATE INDEX "generated_posts_userId_idx" ON "generated_posts"("userId");

-- CreateIndex
CREATE INDEX "generated_posts_accountId_idx" ON "generated_posts"("accountId");

-- CreateIndex
CREATE INDEX "generated_posts_status_idx" ON "generated_posts"("status");

-- CreateIndex
CREATE INDEX "generated_posts_createdAt_idx" ON "generated_posts"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "generated_post_metadata_postId_key" ON "generated_post_metadata"("postId");

-- CreateIndex
CREATE INDEX "ai_memories_userId_idx" ON "ai_memories"("userId");

-- CreateIndex
CREATE INDEX "ai_memories_accountId_idx" ON "ai_memories"("accountId");

-- CreateIndex
CREATE INDEX "ai_memories_memoryType_idx" ON "ai_memories"("memoryType");

-- CreateIndex
CREATE INDEX "miss_events_accountId_idx" ON "miss_events"("accountId");

-- CreateIndex
CREATE INDEX "miss_events_missedAt_idx" ON "miss_events"("missedAt");

-- CreateIndex
CREATE INDEX "miss_events_status_idx" ON "miss_events"("status");

-- CreateIndex
CREATE INDEX "notifications_userId_idx" ON "notifications"("userId");

-- CreateIndex
CREATE INDEX "notifications_isRead_idx" ON "notifications"("isRead");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_key" ON "sessions"("token");

-- CreateIndex
CREATE INDEX "analysis_jobs_userId_idx" ON "analysis_jobs"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "approval_tokens_token_key" ON "approval_tokens"("token");

-- CreateIndex
CREATE INDEX "approval_tokens_postId_idx" ON "approval_tokens"("postId");

-- CreateIndex
CREATE INDEX "approval_tokens_expiresAt_idx" ON "approval_tokens"("expiresAt");

-- CreateIndex
CREATE INDEX "agent_run_logs_accountId_idx" ON "agent_run_logs"("accountId");

-- CreateIndex
CREATE INDEX "agent_run_logs_runAt_idx" ON "agent_run_logs"("runAt");

-- CreateIndex
CREATE INDEX "agent_run_logs_actionTaken_idx" ON "agent_run_logs"("actionTaken");

-- CreateIndex
CREATE INDEX "tracked_posts_accountId_idx" ON "tracked_posts"("accountId");

-- CreateIndex
CREATE INDEX "tracked_posts_postedAt_idx" ON "tracked_posts"("postedAt");

-- CreateIndex
CREATE UNIQUE INDEX "posting_streaks_accountId_key" ON "posting_streaks"("accountId");

-- AddForeignKey
ALTER TABLE "brand_profiles" ADD CONSTRAINT "brand_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connected_accounts" ADD CONSTRAINT "connected_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_brand_analyses" ADD CONSTRAINT "account_brand_analyses_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "connected_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_schedules" ADD CONSTRAINT "account_schedules_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "connected_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_settings" ADD CONSTRAINT "account_settings_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "connected_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_plans" ADD CONSTRAINT "content_plans_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_plans" ADD CONSTRAINT "content_plans_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "connected_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_plan_items" ADD CONSTRAINT "content_plan_items_planId_fkey" FOREIGN KEY ("planId") REFERENCES "content_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_posts" ADD CONSTRAINT "generated_posts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_posts" ADD CONSTRAINT "generated_posts_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "connected_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_posts" ADD CONSTRAINT "generated_posts_planItemId_fkey" FOREIGN KEY ("planItemId") REFERENCES "content_plan_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_post_metadata" ADD CONSTRAINT "generated_post_metadata_postId_fkey" FOREIGN KEY ("postId") REFERENCES "generated_posts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generation_histories" ADD CONSTRAINT "generation_histories_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generation_histories" ADD CONSTRAINT "generation_histories_postId_fkey" FOREIGN KEY ("postId") REFERENCES "generated_posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_feedback" ADD CONSTRAINT "post_feedback_postId_fkey" FOREIGN KEY ("postId") REFERENCES "generated_posts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_feedback" ADD CONSTRAINT "post_feedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_edits" ADD CONSTRAINT "post_edits_postId_fkey" FOREIGN KEY ("postId") REFERENCES "generated_posts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_edits" ADD CONSTRAINT "post_edits_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_memories" ADD CONSTRAINT "ai_memories_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_memories" ADD CONSTRAINT "ai_memories_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "connected_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "miss_events" ADD CONSTRAINT "miss_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "miss_events" ADD CONSTRAINT "miss_events_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "connected_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "miss_events" ADD CONSTRAINT "miss_events_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "account_schedules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_metrics" ADD CONSTRAINT "platform_metrics_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "connected_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "uploaded_media" ADD CONSTRAINT "uploaded_media_postId_fkey" FOREIGN KEY ("postId") REFERENCES "generated_posts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_jobs" ADD CONSTRAINT "refresh_jobs_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "connected_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_tokens" ADD CONSTRAINT "approval_tokens_postId_fkey" FOREIGN KEY ("postId") REFERENCES "generated_posts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_run_logs" ADD CONSTRAINT "agent_run_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_run_logs" ADD CONSTRAINT "agent_run_logs_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "connected_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracked_posts" ADD CONSTRAINT "tracked_posts_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "connected_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posting_streaks" ADD CONSTRAINT "posting_streaks_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "connected_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
