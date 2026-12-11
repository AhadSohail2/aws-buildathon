-- CreateEnum
CREATE TYPE "OrderSource" AS ENUM ('storefront', 'whatsapp', 'manual');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN "source" "OrderSource" NOT NULL DEFAULT 'storefront';
