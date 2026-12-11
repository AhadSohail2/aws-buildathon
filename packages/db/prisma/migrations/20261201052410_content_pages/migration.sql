-- AlterTable
ALTER TABLE "store_pages" ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'home',
ADD COLUMN     "menu" TEXT NOT NULL DEFAULT 'none',
ADD COLUMN     "seoDescription" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "visible" BOOLEAN NOT NULL DEFAULT true;
