/*
  Warnings:

  - You are about to drop the column `codEnabled` on the `payment_settings` table. All the data in the column will be lost.
  - You are about to drop the column `codFee` on the `payment_settings` table. All the data in the column will be lost.
  - You are about to drop the column `codMaxOrder` on the `payment_settings` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "payment_settings" DROP COLUMN "codEnabled",
DROP COLUMN "codFee",
DROP COLUMN "codMaxOrder";
