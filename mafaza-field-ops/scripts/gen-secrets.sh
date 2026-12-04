#!/usr/bin/env bash
# Prints fresh random secrets in .env format.  Usage: ./scripts/gen-secrets.sh >> .env
set -euo pipefail
r() { openssl rand -base64 "$1" | tr -d '\n=+/' | cut -c1-"$2"; }
echo "POSTGRES_PASSWORD=$(r 48 40)"
echo "REDIS_PASSWORD=$(r 48 40)"
echo "MINIO_ROOT_USER=mafaza-$(r 12 8)"
echo "MINIO_ROOT_PASSWORD=$(r 48 40)"
echo "JWT_ACCESS_SECRET=$(r 64 64)"
echo "OFFLINE_TOKEN_SECRET=$(r 64 64)"
echo "DATA_ENCRYPTION_KEY=$(openssl rand -base64 32)"
echo "BACKUP_PASSPHRASE=$(r 48 40)"
echo "SEED_ADMIN_PASSWORD=Mf-$(r 24 14)9!"
