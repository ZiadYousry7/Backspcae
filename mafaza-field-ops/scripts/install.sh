#!/usr/bin/env bash
# One-command installation on a fresh Ubuntu 22.04/24.04 server (run as root from mafaza-field-ops/).
#
#   ./scripts/install.sh --email it@company.com                       # no domain yet: uses <ip>.sslip.io names
#   ./scripts/install.sh --email it@company.com --domain mafaza.com   # portal.mafaza.com + api.mafaza.com
#
# Safe to run again (upgrade): existing .env and its secrets are kept, never regenerated.
set -euo pipefail
cd "$(dirname "$0")/.."

DOMAIN=""; EMAIL=""
while [ $# -gt 0 ]; do
  case "$1" in
    --domain) DOMAIN="$2"; shift 2 ;;
    --email) EMAIL="$2"; shift 2 ;;
    *) echo "Unknown option $1"; exit 1 ;;
  esac
done
[ "$(id -u)" = 0 ] || { echo "Run as root (sudo)."; exit 1; }

echo "==> 1/5 Docker"
if ! docker compose version >/dev/null 2>&1; then
  apt-get update -qq
  apt-get install -y -qq docker.io docker-compose-v2 openssl curl
  systemctl enable --now docker
fi

echo "==> 2/5 Settings and secrets"
if [ ! -f .env ]; then
  [ -n "$EMAIL" ] || { echo "First install needs --email (HTTPS certificate contact)."; exit 1; }
  if [ -n "$DOMAIN" ]; then
    WEB="portal.$DOMAIN"; API="api.$DOMAIN"
  else
    IP=$(curl -fsS https://api.ipify.org)
    WEB="portal.${IP//./-}.sslip.io"; API="api.${IP//./-}.sslip.io"
  fi
  cp .env.production.example .env
  sed -i "s#^WEB_DOMAIN=.*#WEB_DOMAIN=$WEB#; s#^API_DOMAIN=.*#API_DOMAIN=$API#; s#^ACME_EMAIL=.*#ACME_EMAIL=$EMAIL#" .env
  ./scripts/gen-secrets.sh >> .env
  chmod 600 .env
  echo "    New .env created with fresh secrets. Copy it to the company password manager now."
else
  echo "    Keeping existing .env (secrets unchanged)."
fi
set -a; . ./.env; set +a

echo "==> 3/5 Build and start (first time takes ~5-10 min)"
docker compose up -d --build --wait

echo "==> 4/5 Reference data and first admin (never demo data)"
docker compose exec -T backend node dist/database/seeds/seed.js

echo "==> 5/5 Nightly backup at 02:30"
CRON="30 2 * * * root cd $(pwd) && ./scripts/backup.sh >> /var/log/mafaza-backup.log 2>&1"
echo "$CRON" > /etc/cron.d/mafaza-backup

cat <<EOF

Mafaza Field Operations is running.
  Portal:      https://$WEB_DOMAIN
  Mobile API:  https://$API_DOMAIN/api/v1
  First login: admin / the SEED_ADMIN_PASSWORD value in .env (must be changed at first login)

Next:
  * Phone app: set the GitHub repository variable MFO_API_URL=https://$API_DOMAIN/api/v1,
    push, and download "mafaza-field-apk" from the GitHub Actions run.
  * Firewall: allow only 22 (office IP), 80 and 443.
  * Copy backups off this server (BACKUP_DIR in .env) - see docs/DEPLOYMENT.md section 6.
EOF
