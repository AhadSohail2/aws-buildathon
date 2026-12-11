-- Drop courier integrations: accounts, order assignment, settlement and scan columns.

DROP TABLE IF EXISTS "courier_accounts";

ALTER TABLE "orders" DROP COLUMN IF EXISTS "courier";
ALTER TABLE "settlement_batches" DROP COLUMN IF EXISTS "courier";
ALTER TABLE "scan_events" DROP COLUMN IF EXISTS "courier";
ALTER TABLE "scan_events" DROP COLUMN IF EXISTS "expectedCourier";

DROP TYPE IF EXISTS "Courier";
