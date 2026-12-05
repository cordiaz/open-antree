#!/usr/bin/env bash
# Dumps the production database to $BACKUP_DIR and keeps $KEEP_DAYS days of
# dumps. Runs daily from open-antree-backup.timer.
# Restore: docker exec -i open-antree-postgres pg_restore -U antree \
#   --clean --if-exists -d antree_prod < antree_prod-<date>.dump
#
# Optional, from /etc/open-antree/ops.env (see ops.env.example):
#   BACKUP_REMOTE    rclone remote:path that each dump is also copied to, so a
#                    lost server doesn't take its backups with it
#   BACKUP_PING_URL  healthchecks.io-style URL told about start, success and
#                    failure, so a backup that stops happening raises an alert
set -euo pipefail

BACKUP_DIR=${BACKUP_DIR:-/var/backups/open-antree}
KEEP_DAYS=${KEEP_DAYS:-14}
CONTAINER=${CONTAINER:-open-antree-postgres}
DB=${DB:-antree_prod}
DB_SUPERUSER=${DB_SUPERUSER:-antree}
BACKUP_REMOTE=${BACKUP_REMOTE:-}
BACKUP_REMOTE_KEEP_DAYS=${BACKUP_REMOTE_KEEP_DAYS:-30}
BACKUP_PING_URL=${BACKUP_PING_URL:-}

ping() {
  if [[ -n $BACKUP_PING_URL ]]; then
    curl -fsS -m 10 --retry 3 -o /dev/null --data-raw "${2:-}" \
      "$BACKUP_PING_URL$1" || true
  fi
}
file=
trap 'rm -f "$file.partial"; ping /fail "backup.sh failed at line $LINENO"' ERR
ping /start

umask 077
mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/$DB-$(date +%Y%m%d-%H%M%S).dump"
docker exec "$CONTAINER" pg_dump -U "$DB_SUPERUSER" -Fc "$DB" > "$file.partial"
mv "$file.partial" "$file"
find "$BACKUP_DIR" -name "$DB-*.dump" -mtime +"$KEEP_DAYS" -delete
echo "Backup written to $file"

if [[ -n $BACKUP_REMOTE ]]; then
  rclone copy "$file" "$BACKUP_REMOTE"
  rclone delete --min-age "${BACKUP_REMOTE_KEEP_DAYS}d" \
    --include "$DB-*.dump" "$BACKUP_REMOTE"
  echo "Copied to $BACKUP_REMOTE"
fi

ping "" "$(basename "$file") $(du -h "$file" | cut -f1)"
