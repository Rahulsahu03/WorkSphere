#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:-./backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"

echo "Creating PostgreSQL backup in $BACKUP_DIR/worksphere-$TIMESTAMP.sql.gz"
pg_dump "${DATABASE_URL:?DATABASE_URL is required}" | gzip > "$BACKUP_DIR/worksphere-$TIMESTAMP.sql.gz"
echo "Backup complete."
