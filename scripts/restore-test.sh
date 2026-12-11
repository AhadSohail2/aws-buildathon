#!/usr/bin/env bash
# Proves a backup restores: loads it into a scratch database and compares row
# counts with the live database. Usage: scripts/restore-test.sh <file.dump>
set -euo pipefail
FILE="${1:?usage: restore-test.sh <file.dump>}"
CONTAINER="${DB_CONTAINER:-crackastore-db}"
SCRATCH="crackastore_restore_test"
psql() { docker exec -i "$CONTAINER" psql -U crackastore -v ON_ERROR_STOP=1 -qtA "$@"; }

psql -d postgres -c "DROP DATABASE IF EXISTS $SCRATCH" >/dev/null
psql -d postgres -c "CREATE DATABASE $SCRATCH" >/dev/null
docker exec -i "$CONTAINER" pg_restore -U crackastore -d "$SCRATCH" --no-owner < "$FILE"

status=0
for t in tenants products orders order_lines settlement_batches store_pages '"user"'; do
  live=$(psql -d crackastore -c "SELECT count(*) FROM $t")
  restored=$(psql -d "$SCRATCH" -c "SELECT count(*) FROM $t")
  mark="ok"; [ "$live" = "$restored" ] || { mark="MISMATCH"; status=1; }
  printf '%-20s live=%-6s restored=%-6s %s\n' "$t" "$live" "$restored" "$mark"
done
psql -d postgres -c "DROP DATABASE $SCRATCH" >/dev/null
[ $status -eq 0 ] && echo "Restore test passed." || echo "Restore test FAILED."
exit $status
