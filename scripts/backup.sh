#!/usr/bin/env bash
# Daily database backup (custom format, compressed). Keeps the last 14.
# Usage: scripts/backup.sh [backup-dir]     (cron: 0 3 * * * /app/scripts/backup.sh)
set -euo pipefail
DIR="${1:-backups}"
CONTAINER="${DB_CONTAINER:-crackastore-db}"
mkdir -p "$DIR"
FILE="$DIR/crackastore-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker exec "$CONTAINER" pg_dump -U crackastore -d crackastore -Fc > "$FILE"
echo "Backup written: $FILE ($(du -h "$FILE" | cut -f1))"
ls -1t "$DIR"/crackastore-*.dump | tail -n +15 | xargs -r rm --
