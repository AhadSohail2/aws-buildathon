-- Brand rename: the RLS-bound application role becomes crackastore_app.
-- Earlier migrations created it as kaarobar_app and stay untouched (their
-- checksums are recorded); this renames it on existing and fresh databases.
-- Grants and RLS policies follow the role, so nothing else changes.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kaarobar_app')
     AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'crackastore_app') THEN
    ALTER ROLE kaarobar_app RENAME TO crackastore_app;
  END IF;
END
$$;
