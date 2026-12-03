#!/usr/bin/env bash
# Dumps the production database to $BACKUP_DIR and keeps $KEEP_DAYS days of
# dumps. Runs daily from open-antree-backup.timer.
# Restore: docker exec -i open-antree-postgres pg_restore -U antree \
#   --clean --if-exists -d antree_prod < antree_prod-<date>.dump
set -euo pipefail

BACKUP_DIR=${BACKUP_DIR:-/var/backups/open-antree}
KEEP_DAYS=${KEEP_DAYS:-14}
CONTAINER=${CONTAINER:-open-antree-postgres}
DB=${DB:-antree_prod}
DB_SUPERUSER=${DB_SUPERUSER:-antree}

umask 077
mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/$DB-$(date +%Y%m%d-%H%M%S).dump"
docker exec "$CONTAINER" pg_dump -U "$DB_SUPERUSER" -Fc "$DB" > "$file.partial"
mv "$file.partial" "$file"
find "$BACKUP_DIR" -name "$DB-*.dump" -mtime +"$KEEP_DAYS" -delete
echo "Backup written to $file"
