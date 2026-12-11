-- AlterTable
ALTER TABLE "products" ADD COLUMN     "costPrice" INTEGER,
ADD COLUMN     "description" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "images" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "weightGrams" INTEGER NOT NULL DEFAULT 500;
