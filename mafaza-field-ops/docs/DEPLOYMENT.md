# Deployment

## 1. Server
| Item | Recommendation (20–50 coordinators) |
|---|---|
| VM | 2 vCPU, 4 GB RAM, 60 GB SSD (Ubuntu 24.04 LTS) |
| Software | Docker Engine + Compose plugin, `openssl` |
| Network | Ports 80 and 443 open; everything else closed (`ufw allow 80,443/tcp`, SSH limited to the office IP) |
| DNS | `portal.<domain>` and `api.<domain>` → server IP |
| Backups | A second location (another provider or region) for the nightly backup files |

## 2. First installation
**One command** (fresh Ubuntu server, as root): installs Docker, creates `.env` with fresh secrets, starts everything, creates the first admin and schedules the nightly backup. Safe to re-run for upgrades; it never replaces existing secrets.
```bash
git clone <repo> /opt/mafaza && cd /opt/mafaza/mafaza-field-ops
./scripts/install.sh --email it@<domain> --domain <domain>   # portal.<domain> + api.<domain>
./scripts/install.sh --email it@<domain>                     # pilot without a domain: <server-ip>.sslip.io names
```
For a pilot without a company domain, the `sslip.io` names point at the server's IP and still get a real HTTPS certificate. Use the company domain for production.

The same steps by hand:
```bash
git clone <repo> /opt/mafaza && cd /opt/mafaza/mafaza-field-ops
cp .env.production.example .env
./scripts/gen-secrets.sh >> .env
nano .env        # set WEB_DOMAIN, API_DOMAIN, ACME_EMAIL
chmod 600 .env
docker compose up -d --build
docker compose ps                     # all services "healthy"
docker compose exec backend node dist/database/seeds/seed.js
```
* Migrations run automatically every time the API starts.
* The seed creates roles, permissions, units and the `admin` user with `SEED_ADMIN_PASSWORD`, who must change it at first login. It never creates demo data in production.
* Then sign in at `https://portal.<domain>` and follow the [ADMIN-MANUAL](ADMIN-MANUAL.md) set-up order: areas → branches → products → users → devices → schedules → visit plans.

**Store `.env` in the company password manager.** Losing `DATA_ENCRYPTION_KEY` makes the stored photos and backups unreadable.

## 3. Mobile apps
```bash
cd mobile
flutter build apk --release --dart-define=API_URL=https://api.<domain>/api/v1 --dart-define=APP_VERSION=1.0.0   # Android
flutter build ipa --release --dart-define=API_URL=https://api.<domain>/api/v1 --dart-define=APP_VERSION=1.0.0   # iOS (macOS + Xcode)
```
| Platform | Needed from the company |
|---|---|
| Android | Upload keystore (`android/key.properties`, never committed). Distribute via Google Play (internal or closed track) or managed MDM. |
| iOS | Apple Developer account (organization), bundle id `com.mafaza.mafazaField`, distribution certificate + provisioning profile. Distribute via TestFlight or Apple Business Manager (custom app). |

CI already builds an unsigned APK and an unsigned iOS build on every push. Add signing secrets to the repository to get store-ready artifacts.

Phone settings to brief coordinators on: location "Allow all the time", battery optimisation **off** for Mafaza Field (Android), notifications allowed.

## 4. Optional integrations
| Setting | Effect |
|---|---|
| `STORAGE_DRIVER=s3` + `S3_*` | Photos in an S3-compatible bucket (enable versioning and server-side encryption at the provider) instead of the encrypted local volume |
| `--profile clamav` + `CLAMAV_HOST=clamav` | Malware scanning of uploads |
| `FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_JSON` | Push notifications (otherwise in-app only) |
| `SENTRY_DSN` | Error monitoring |
| Play Integrity / App Attest keys (`backend/.env.example`) | Hardware-backed app/device attestation |
| External PostgreSQL | Set `DATABASE_URL` and `DATABASE_SSL=true` + `DATABASE_SSL_CA`, then remove the `db` service |

## 5. Monitoring
| Check | How |
|---|---|
| Uptime | External monitor (e.g. UptimeRobot) on `https://api.<domain>/api/v1/health/live` and the portal `/login`, every 1 min |
| Readiness | `GET /api/v1/health` → database, PostGIS, Redis status and last migration |
| Containers | `docker compose ps` (health checks on API, web, DB, Redis); restart policy `unless-stopped` |
| Logs | `docker compose logs -f backend` — JSON lines (rotated 5 × 20 MB per service) |
| Business alerts | In the portal: stale devices, missed visits, suspicious activity (rules in Settings) |
| Backups | Check the daily `backup ok` line in `/var/log/mafaza-backup.log` |

## 6. Backup and restore
```bash
./scripts/backup.sh                                     # DB dump + photos → encrypted file in BACKUP_DIR, keeps 30 days
./scripts/restore.sh /var/backups/mafaza/mafaza-<ts>.tar.gz.enc   # asks you to type RESTORE
```
* Schedule `backup.sh` nightly via cron (see the script header) and copy `BACKUP_DIR` off-site.
* **Test a restore every month** on a staging server. Drill done at hand-over on the Docker stack: backup encrypted, a tampered file refused, database rows and photos returned exactly to the backup point, health green after restore.
* Targets: RPO ≤ 24 h (nightly backups). For a smaller RPO, use a managed PostgreSQL with point-in-time recovery. RTO about 1 h.

## 7. Upgrades and rollback
```bash
./scripts/backup.sh
git pull && docker compose up -d --build      # migrations run on start
docker compose ps && curl -fsS https://api.<domain>/api/v1/health
```
**Rollback:** `git checkout <previous tag> && docker compose up -d --build`. If a migration must be reverted, restore the pre-upgrade backup. Ship mobile updates *after* the API, because the API stays backward-compatible with the previous app version.
