#!/usr/bin/env bash
# Restores a backup made by scripts/backup.sh (database + photos). Destroys the current data.
#   ./scripts/restore.sh /var/backups/mafaza/mafaza-20261204T021500Z.tar.gz.enc [--yes]
# Test this monthly on a staging server: an untested backup is not a backup.
set -euo pipefail
cd "$(dirname "$0")/.."
FILE="${1:?usage: restore.sh <backup.tar.gz.enc> [--yes]}"
set -a; . ./.env; set +a
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE must be set in .env}"

if [ -f "$FILE.sha256" ]; then
  ( cd "$(dirname "$FILE")" && sha256sum -c "$(basename "$FILE").sha256" )
else
  echo "warning: no checksum file next to the backup"
fi
if [ "${2:-}" != "--yes" ]; then
  read -r -p "This REPLACES the current database and photos with $FILE. Type RESTORE to continue: " a
  [ "$a" = "RESTORE" ] || { echo "aborted"; exit 1; }
fi

WORK="$(mktemp -d)"
chmod 777 "$WORK"
trap 'rm -rf -- "$WORK"' EXIT
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$FILE" | tar -C "$WORK" -xzf -
[ -s "$WORK/db.dump" ] || { echo "backup has no database dump"; exit 1; }

echo "stopping API and portal…"
docker compose stop web backend
docker compose up -d db minio
docker compose exec -T db pg_restore -U "${POSTGRES_USER:-mafaza}" -d "${POSTGRES_DB:-mafaza}" --clean --if-exists --no-owner --single-transaction < "$WORK/db.dump"
if [ -d "$WORK/photos" ]; then
  docker compose run --rm -T --no-deps -v "$WORK:/backup" --entrypoint /bin/sh minio-init -c \
    'mc alias set local http://minio:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null && mc mb --ignore-existing local/$S3_BUCKET && mc mirror --quiet --overwrite /backup/photos local/$S3_BUCKET'
fi
docker compose up -d backend web
echo "restore complete: $(cat "$WORK/manifest.json" 2>/dev/null)"
