#!/usr/bin/env bash
set -euo pipefail

ARCHIVE_PATH="${1:?Usage: restore-db.sh <path-to-backup.sql.gz>}"

echo "Restoring PostgreSQL backup from $ARCHIVE_PATH"
gunzip -c "$ARCHIVE_PATH" | psql "${DATABASE_URL:?DATABASE_URL is required}"
echo "Restore complete. Verify row counts via SELECT COUNT(*) FROM projects;"
