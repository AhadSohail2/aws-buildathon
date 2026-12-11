-- AlterTable
ALTER TABLE "settlement_batches" ADD COLUMN     "collected" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "parcels" INTEGER NOT NULL DEFAULT 0;
