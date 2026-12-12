-- Drop COD settlement ledger: batches, disputes, and parcels.

DROP TABLE IF EXISTS "dispute_parcels";
DROP TABLE IF EXISTS "disputes";
DROP TABLE IF EXISTS "settlement_batches";
DROP TYPE IF EXISTS "SettlementStatus";
