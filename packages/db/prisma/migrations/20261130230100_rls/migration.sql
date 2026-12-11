-- Row-level security for tenant data.
--
-- The application connects as `kaarobar_app`, which does not own the tables,
-- so these policies always apply to it. Each request runs inside a
-- transaction that sets app.tenant_id (see withTenant in src/client.ts).
-- With the setting missing, current_setting(..., true) is NULL and no rows
-- match — reads return nothing and writes are rejected.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kaarobar_app') THEN
    CREATE ROLE kaarobar_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO kaarobar_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kaarobar_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kaarobar_app;
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    REVOKE ALL ON "_prisma_migrations" FROM kaarobar_app;
  END IF;
END
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'products', 'orders', 'order_lines', 'shipment_events', 'courier_accounts',
    'city_mappings', 'settlement_batches', 'disputes', 'dispute_parcels',
    'scan_events', 'store_pages', 'carts', 'cart_lines'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING ("tenantId" = current_setting(''app.tenant_id'', true))
         WITH CHECK ("tenantId" = current_setting(''app.tenant_id'', true))',
      t
    );
  END LOOP;
END
$$;
