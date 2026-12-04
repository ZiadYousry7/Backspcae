# Mafaza Field Operations — V1

Field-coordinator management for retail branches. The system covers sign-in, work sessions, scheduled visits, stock counts, out-of-stock (OOS) records with photos, live tracking during work sessions, approvals, alerts, reports and administration.

| Part | Tech | Folder |
|---|---|---|
| Coordinator app (Android + iOS), Arabic RTL by default, offline-first | Flutter 3.50, Riverpod, SQLCipher | [`mobile/`](mobile/README.md) |
| Web portal: Supervisor, Management, Admin (Arabic / English) | Next.js 16, React 19, Tailwind, Leaflet | `web/` |
| API, business rules, risk engine, sync, reports | NestJS 12, TypeORM, PostgreSQL 16 + PostGIS, Redis | `backend/` |
| Deployment | Docker Compose, Caddy (automatic HTTPS), GitHub Actions CI | `docker-compose.yml`, `deploy/`, `scripts/` |

## Documentation
| Document | For |
|---|---|
| [ARCHITECTURE](docs/ARCHITECTURE.md) | Components, data flow, offline design, ERD, API map |
| [SECURITY](docs/SECURITY.md) | Controls, threat model, what is *not* covered |
| [DEPLOYMENT](docs/DEPLOYMENT.md) | Server setup, TLS, first admin, mobile builds, monitoring, backup/restore, upgrades |
| [REPORTING](docs/REPORTING.md) | Official KPI formulas and report list |
| [TEST-CASES](docs/TEST-CASES.md) | 18 acceptance scenarios + security tests → automated tests |
| [USER-MANUAL](docs/USER-MANUAL.md) | Coordinators (Arabic + English) |
| [ADMIN-MANUAL](docs/ADMIN-MANUAL.md) | Supervisors, management, administrators |
| [UI-UX](docs/UI-UX.md) | Screens, language/RTL rules, status colours |
| [PRIVACY](docs/PRIVACY.md) | What is collected, when, who sees it, retention |
| [LIMITATIONS](docs/LIMITATIONS.md) | Known limits and risks of V1 (read before go-live) |
| [DEMO](docs/DEMO.md) | Final demonstration script |
| [templates/](docs/templates) | Excel import templates (branches, products) |

## Quick start (development)
```bash
# 1. Database + cache
docker run -d --name mfo-db -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgis/postgis:16-3.4
docker run -d --name mfo-redis -p 6379:6379 redis:7-alpine
docker exec mfo-db psql -U postgres -c "CREATE DATABASE mafaza"

# 2. API  → http://localhost:4000/api/v1  (Swagger: /api/docs)
cd backend && cp .env.example .env && npm ci && npm run migration:run && npm run seed && npm run start:dev

# 3. Portal → http://localhost:3000
cd web && cp .env.example .env.local && npm ci && npm run dev

# 4. App (Android emulator)
cd mobile && flutter pub get && flutter run --dart-define=API_URL=http://10.0.2.2:4000/api/v1
```
Demo users (development seed only — never seeded in production): `admin`, `manager`, `supervisor1`, `supervisor2`, `coord1`…`coord5`. The seed prints the demo password.

## Production
See [DEPLOYMENT](docs/DEPLOYMENT.md). In short:
```bash
cp .env.production.example .env && ./scripts/gen-secrets.sh >> .env   # then set WEB_DOMAIN / API_DOMAIN
docker compose up -d --build
docker compose exec backend node dist/database/seeds/seed.js         # roles, permissions, units, first admin
```

## Tests
| Suite | Command | Result at hand-over |
|---|---|---|
| Backend unit | `cd backend && npm run test:unit` | 45 passed |
| Backend API e2e (acceptance, security, admin) | `cd backend && npm run test:e2e` | 50 passed |
| Web build + type check | `cd web && npm run build` | passes |
| Mobile analyze + tests | `cd mobile && flutter analyze && flutter test` | 0 issues, 24 passed |

CI runs all of them on every push (`.github/workflows/mafaza-field-ops.yml`), and also builds the Android APK, the iOS app (unsigned) and the Docker images.
