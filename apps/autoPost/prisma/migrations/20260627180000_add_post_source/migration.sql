-- CreateEnum
CREATE TYPE "PostSource" AS ENUM ('AI', 'MANUAL');

-- AlterTable
ALTER TABLE "generated_posts" ADD COLUMN "source" "PostSource" NOT NULL DEFAULT 'AI';
