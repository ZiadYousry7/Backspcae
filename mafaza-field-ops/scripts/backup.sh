#!/usr/bin/env bash
# Encrypted backup of the database (PostgreSQL custom dump) and all OOS photos (MinIO bucket).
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
chmod 777 "$WORK" # the MinIO client container writes into it
trap 'rm -rf -- "$WORK"' EXIT

echo "[$(date -u +%FT%TZ)] backup start"
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-mafaza}" -d "${POSTGRES_DB:-mafaza}" -Fc > "$WORK/db.dump"
docker compose run --rm -T --no-deps -v "$WORK:/backup" --entrypoint /bin/sh minio-init -c \
  'mc alias set local http://minio:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null && mc mirror --quiet local/$S3_BUCKET /backup/photos'
echo "{\"createdAt\":\"$TS\",\"appVersion\":\"${APP_VERSION:-}\"}" > "$WORK/manifest.json"

tar -C "$WORK" -czf - . | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -out "$OUT"
( cd "$DIR" && sha256sum "$(basename "$OUT")" > "$(basename "$OUT").sha256" )
chmod 600 "$OUT" "$OUT.sha256"

find "$DIR" -name 'mafaza-*.tar.gz.enc*' -type f -mtime +"$KEEP" -delete
echo "[$(date -u +%FT%TZ)] backup ok: $OUT ($(du -h "$OUT" | cut -f1))"
