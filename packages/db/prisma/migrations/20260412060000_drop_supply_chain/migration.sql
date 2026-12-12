-- Remove Supply Chain tables, helpers, and enums. The apps/supply-chain app is gone.
-- Order respects foreign keys. The original create migration is left untouched.

DROP FUNCTION IF EXISTS api_key_tenant(text);
DROP FUNCTION IF EXISTS supply_tenants_with_due_rfqs();

DROP TABLE IF EXISTS "purchase_orders";
DROP TABLE IF EXISTS "quotes";
DROP TABLE IF EXISTS "rfq_suppliers";
DROP TABLE IF EXISTS "rfqs";
DROP TABLE IF EXISTS "supplier_products";
DROP TABLE IF EXISTS "supply_approvals";
DROP TABLE IF EXISTS "supply_events";
DROP TABLE IF EXISTS "supply_inbound_messages";
DROP TABLE IF EXISTS "supply_outbound_messages";
DROP TABLE IF EXISTS "suppliers";
DROP TABLE IF EXISTS "supply_products";
DROP TABLE IF EXISTS "supply_settings";
DROP TABLE IF EXISTS "api_keys";

DROP TYPE IF EXISTS "SupplierLanguage";
DROP TYPE IF EXISTS "RfqStatus";
DROP TYPE IF EXISTS "RfqCreatedBy";
DROP TYPE IF EXISTS "RfqSupplierStatus";
DROP TYPE IF EXISTS "QuoteStatus";
DROP TYPE IF EXISTS "PurchaseOrderStatus";
DROP TYPE IF EXISTS "SupplyApprovalType";
DROP TYPE IF EXISTS "SupplyApprovalStatus";
DROP TYPE IF EXISTS "SupplyActor";
DROP TYPE IF EXISTS "SupplyEventSource";
DROP TYPE IF EXISTS "OutboundMessageStatus";
