#!/usr/bin/env bash
# Encrypted backup of the database (PostgreSQL custom dump) and all OOS photos (photos volume).
# Keep DATA_ENCRYPTION_KEY safe and separate from backups: without it photos and offline keys cannot be read.
#   ./scripts/backup.sh
# Schedule daily on the host, e.g. crontab:
#   15 2 * * * cd /opt/mafaza-field-ops && ./scripts/backup.sh >> /var/log/mafaza-backup.log 2>&1
# Copy BACKUP_DIR off the server (another region / provider): a backup on the same disk is not a backup.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE must be set in .env}"
DIR="${BACKUP_DIR:-./backups}"
KEEP="${BACKUP_RETENTION_DAYS:-30}"
TS="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$DIR/mafaza-$TS.tar.gz.enc"
mkdir -p "$DIR"
WORK="$(mktemp -d)"
trap 'rm -rf -- "$WORK"' EXIT

echo "[$(date -u +%FT%TZ)] backup start"
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-mafaza}" -d "${POSTGRES_DB:-mafaza}" -Fc > "$WORK/db.dump"
if [ "${STORAGE_DRIVER:-local}" = "local" ]; then
  # Photos are already encrypted at rest; copied as-is (they need DATA_ENCRYPTION_KEY to be read).
  docker compose exec -T backend tar -C /app/storage -cf - . > "$WORK/photos.tar"
else
  echo "STORAGE_DRIVER=s3: protect photos with bucket versioning + replication at the provider"
fi
echo "{\"createdAt\":\"$TS\",\"appVersion\":\"${APP_VERSION:-}\"}" > "$WORK/manifest.json"

tar -C "$WORK" -czf - . | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -out "$OUT"
( cd "$DIR" && sha256sum "$(basename "$OUT")" > "$(basename "$OUT").sha256" )
chmod 600 "$OUT" "$OUT.sha256"

find "$DIR" -name 'mafaza-*.tar.gz.enc*' -type f -mtime +"$KEEP" -delete
echo "[$(date -u +%FT%TZ)] backup ok: $OUT ($(du -h "$OUT" | cut -f1))"
