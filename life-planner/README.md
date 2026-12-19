# Life Planner 2.0

One offline-first planner for personal life, work management and New Product Development (NPD).
Web (Next.js PWA) + native iOS/Android (Expo, real SQLite — not a WebView) + Supabase (Postgres, Auth, Storage, RLS).

| Where to look | What it is |
|---|---|
| `docs/PRODUCT_REQUIREMENTS.md` … `docs/TESTING_STRATEGY.md` | The 8 design documents + ADRs |
| `docs/FEATURE_COMPLETION_MATRIX.md` | What is fully built, partial, or needs an external account |
| `docs/QA_REPORT.md` | Test results and known limitations |
| `docs/DEPLOYMENT.md` | Production deployment (Supabase, web, mobile stores) |
| `docs/USER_GUIDE.md` | End-user guide |

## Architecture in one screen

```
apps/web      Next.js 16 · React 19 · Tailwind 4 · Dexie (IndexedDB) · service worker
apps/mobile   Expo SDK 58 · expo-router · expo-sqlite · expo-secure-store
packages/core Shared TypeScript: domain rules, validation (zod), permissions, sync engine,
              SQLite + memory stores, calendar/analytics/finance/NPD logic, CSV/ICS export
supabase/     9 migrations · RLS on every table · approval engine · sync RPCs · pg_cron jobs · pgTAP tests
```

Approved architectural decisions (unchanged):
1. **Full offline** — every screen reads the local DB; writes go to a sync queue with retry/backoff,
   conflict detection and manual resolution (never a silent overwrite). Offline approvals stay
   *Pending Synchronization* until the server validates them.
2. **Fixed NPD stages** — 10 stages, immutable in the database; no rename/reorder/skip.
3. **Hybrid access** — owner/admin governs the organization; invited users see only what they are
   assigned; personal data is never visible to work collaborators or admins (enforced by RLS).

## Quick start (local)

Prerequisites: Node ≥ 20, Docker, `psql` (for DB tests).

```bash
cd life-planner
npm install
npm run db:start                     # local Supabase (Postgres, Auth, Storage, Mailpit)
npx supabase status                  # copy API URL + anon key
cp apps/web/.env.example apps/web/.env.local        # paste URL + anon key
cp apps/mobile/.env.example apps/mobile/.env        # same values (use your LAN IP for a phone)
npm run dev                          # web on http://localhost:3000
cd apps/mobile && npx expo start     # mobile (Expo Go / dev build)
```

Sign-up emails arrive in Mailpit at http://127.0.0.1:54324.

## Tests

| Command | Covers |
|---|---|
| `npm run test:db` | pgTAP: RLS/privacy, NPD lifecycle & approvals, sync RPCs, scheduled jobs |
| `npm test -w @lp/core` | Domain rules, sync engine (offline/conflict/retry), SQLite store, analytics, calendar |
| `npm run test:integration -w @lp/core` | Sync engine against the real local Supabase |
| `npm test -w @lp/web` | Dexie store persistence and per-user isolation |
| `npm run test:e2e -w @lp/web` | Playwright on the production build (desktop + Pixel 7) |
| `npx tsc --noEmit` in `apps/mobile`, `npx expo export` | Mobile type safety and native bundles |

## Security notes
- No secrets in the repo. Only public values (Supabase URL + anon key) reach clients; the
  service-role key is used only by tests at runtime from `supabase status`.
- Web session lives in cookies managed by Supabase SSR (no tokens in localStorage). Mobile session
  lives in the OS keychain/keystore (expo-secure-store).
- Each user gets a separate local database; it is deleted on sign-out.
