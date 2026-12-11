-- CreateEnum
CREATE TYPE "LabelColor" AS ENUM ('neutral', 'gold', 'green', 'red', 'blue', 'ink');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "internalNote" TEXT;

-- CreateTable
CREATE TABLE "order_labels" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" "LabelColor" NOT NULL DEFAULT 'neutral',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_labels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_label_links" (
    "tenantId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "labelId" TEXT NOT NULL,

    CONSTRAINT "order_label_links_pkey" PRIMARY KEY ("orderId","labelId")
);

-- CreateIndex
CREATE UNIQUE INDEX "order_labels_tenantId_name_key" ON "order_labels"("tenantId", "name");

-- CreateIndex
CREATE INDEX "order_label_links_tenantId_labelId_idx" ON "order_label_links"("tenantId", "labelId");

-- AddForeignKey
ALTER TABLE "order_labels" ADD CONSTRAINT "order_labels_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_label_links" ADD CONSTRAINT "order_label_links_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_label_links" ADD CONSTRAINT "order_label_links_labelId_fkey" FOREIGN KEY ("labelId") REFERENCES "order_labels"("id") ON DELETE CASCADE ON UPDATE CASCADE;
