# System Architecture

## 1. Stack decision
| Layer | Choice | Reason |
|---|---|---|
| Monorepo | npm workspaces + Turborepo | Zero extra package manager, cached task graph |
| Shared logic | `packages/core` (TypeScript, Zod) | One source of truth for types, validation, business rules, permissions, sync engine — used by web, mobile and tests |
| Web | Next.js 16 (App Router), React 19, Tailwind CSS 4, Recharts, Lucide, date-fns, dnd-kit | Requested stack; SSR for auth pages, client-first for offline screens |
| Web local DB | IndexedDB via Dexie | Mature, transactional, indexed queries |
| PWA | Service worker caching app shell | Web works offline after first load |
| Mobile | Expo (React Native) + expo-sqlite + expo-secure-store + expo-notifications | Native app (not a WebView), same core package |
| Backend | Supabase: Postgres 17, Auth, Storage, RLS, SQL RPCs | Managed, RLS-native, no custom server to run |
| Tests | Vitest (core + web units), SQL test suite against real local Supabase, Playwright E2E | Real database, real RLS |

## 2. Repository layout
```
life-planner/
├─ apps/
│  ├─ web/            Next.js app (sidebar UI, dashboards, tables, Kanban, Gantt)
│  └─ mobile/         Expo app (bottom tabs, quick add, SQLite)
├─ packages/
│  └─ core/           types · schemas · rules (npd, finance, habits, goals, tasks) ·
│                     permissions · sync engine · date utils · design tokens
├─ supabase/
│  ├─ migrations/     ordered SQL migrations (schema, RLS, triggers, RPCs)
│  ├─ tests/          SQL security & workflow tests (run against local stack)
│  └─ seed.sql        reference data (currencies, categories)
└─ docs/              PRD, architecture, schema, roles, sync, NPD, roadmap, testing
```

## 3. Runtime data flow (offline-first)
```
UI ──read──▶ Local DB (IndexedDB / SQLite)  ◀──apply pulled rows──┐
UI ──write─▶ Local DB + Outbox op (same transaction)              │
                     │                                             │
              SyncEngine (core) ── push ops ─▶ rpc sync_push ──▶ Postgres (RLS + triggers)
                     ◀────── results / conflicts ──────────────────┘
              SyncEngine ── pull since cursor ─▶ rpc sync_pull ──▶ rows changed after server_seq
```
* UI **never** waits for the network. Every read is local; every write is local-first.
* The server is the source of truth after a successful push. RLS + triggers re-validate everything
  (a tampered client cannot bypass stage gates, locks, or ownership).

## 4. Security architecture
* **Auth**: Supabase Auth (email+password, email verification, password reset). Web uses `@supabase/ssr`
  HTTP-only cookie session; mobile uses SecureStore. No tokens in `localStorage`.
* **Authorization**: (1) RLS on every table, (2) SECURITY INVOKER RPCs so RLS applies to sync,
  (3) BEFORE triggers force server-owned columns (`owner_id`, `version`, `server_seq`, timestamps),
  (4) `packages/core/permissions` mirrors the same rules for UI affordances only.
* **Privacy wall**: personal tables (`journal_entries`, `mood_logs`, `transactions`, `habits`…) have a
  single `owner_id = auth.uid()` policy — no organization role can read them.
* **Local encryption**: web IndexedDB is origin-isolated and cleared on logout; mobile SQLite stores
  data in the app sandbox; tokens live in Keychain/Keystore via SecureStore.

## 5. Key technical decisions (ADR log)
| ADR | Decision | Alternatives rejected |
|---|---|---|
| 001 | Client-generated UUIDs for every row | Server IDs break offline creation |
| 002 | Monotonic `server_seq` (global sequence) as pull cursor | Timestamps — clock skew loses rows |
| 003 | Field-level 3-way merge (`patch` + `base`) | Last-write-wins silently loses data (forbidden by spec) |
| 004 | Soft delete (`deleted_at`) tombstones | Hard delete can't be synced |
| 005 | NPD stage machine in Postgres triggers | App-only checks can be bypassed offline |
| 006 | Approvals insert-only table | Updatable rows lose audit trail |
| 007 | Money as `bigint` minor units + currency | Floats cause rounding errors |
| 008 | Generic schema-driven CRUD screens for simple modules; bespoke screens for complex ones | Hand-coding 25 forms duplicates logic |
| 009 | Next 16 `proxy.ts` for route protection + server-side session refresh | Deprecated `middleware.ts` |

## 6. Integrations (prepared, not live)
| Integration | Status | Interface |
|---|---|---|
| Apple Health / Health Connect | Adapter interface `HealthProvider` in core; activities table has `source` + `external_id` | needs native modules + entitlements |
| Push (APNs/FCM via Expo) | `push_tokens` table + notification outbox | needs Expo project + credentials |
| Email | `notification_outbox` rows with `channel='email'` | needs SMTP / Resend key |
| ERP | `npd_planning_view` + documented RPCs | needs ERP spec |
