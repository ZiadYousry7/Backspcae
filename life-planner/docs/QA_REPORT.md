# QA Report — Life Planner 2.0

Date: 2026-12-19 · Branch: `claude/modest-bohr-jmy97b` · Environment: local Supabase (CLI 3.7) + production Next.js build.

## Results

| Suite | Tests | Result |
|---|---|---|
| Database (pgTAP): RLS & privacy | 34 | ✅ pass |
| Database: NPD lifecycle, gates, approvals, immutability | 43 | ✅ pass |
| Database: sync RPCs (push/pull, conflicts, strict entities, tombstones) | 24 | ✅ pass |
| Database: scheduled jobs (date reminders, due-today, de-dup, automation toggle) | 11 | ✅ pass |
| Core unit: rules, sync engine, SQLite store, analytics, recurrence, calendar | 61 | ✅ pass |
| Core integration: sync engine ↔ real Supabase | 5 | ✅ pass |
| Web unit: IndexedDB store persistence / per-user isolation | 3 | ✅ pass |
| Web E2E (Playwright, production build, desktop + Pixel 7) | 10 | ✅ pass |
| **Total automated** | **191** | **✅ all pass** |

Static checks: TypeScript strict — core, web, mobile clean. ESLint (web) 0 errors, 8 warnings
(intentional `<img>` for user-supplied URLs, hard navigations on sign-out, anonymous config exports).
Web production build: 40 routes. Mobile: Android and iOS Hermes bundles export successfully;
`expo-doctor` 17/20 — the 3 failures are network checks that need api.expo.dev (blocked in the build sandbox), not project issues.

## What the E2E suite proves end-to-end
- Sign-up with real email confirmation (Mailpit), password policy, sign-in, sign-out, protected-route redirect.
- Task create → complete persists after reload.
- **Offline**: writes while offline show *Pending sync*, then sync on reconnect; app shell reloads offline via the service worker.
- **NPD**: idea → stage 2 → stage 3 blocked until gate approvals exist (decision 2).
- **Privacy**: a colleague in the same organization cannot see another user's personal task (decision 3).
- Every screen renders without console errors; finance account + global search; mobile layout has no horizontal overflow.

## Issues found and fixed during QA
| Issue | Fix |
|---|---|
| Comments/attachments on NPD samples rejected by a DB check constraint | Migration 0009 + `can_read_entity` support |
| Meeting → task automation ignored the admin on/off toggle | Trigger now honours the toggle and logs runs |
| Search result links pointed to wrong routes | Fixed in core `search.ts` |
| Jobs tests counted rows left by other runs (false failure) | Tests isolate their own data |
| Sign-up E2E raced the auth redirect chain (flaky) | Redirect-safe wait |
| React lint errors (state set in effects, impure renders) | All resolved |

## Known limitations (honest list)
1. **Mobile app covers the daily-use subset** (Today, Tasks, Calendar, NPD approvals/pipeline, Money, Journal,
   Inbox, Sync center). Setup and admin, NPD workspace editing, analytics and exports are web-only.
   Mobile has been type-checked and bundled, **not yet run on a physical device or simulator** (needs Xcode/Android Studio or EAS).
2. **Sync is polling** (every 30 s, on reconnect, on app focus, 1.5 s after a write) — not realtime push.
3. **Email delivery** of notifications is queued in `notification_outbox` but no sender is wired; in-app notifications work. Needs an email provider.
4. **Push notifications** are not implemented (needs Expo push + APNs/FCM credentials).
5. **Apple Health / Health Connect** not connected; fitness is manual entry. No GPS tracking.
6. **Exchange rates** are user-entered (no live feed by design: never mix currencies without an explicit rate).
7. **Web local data at rest**: IndexedDB is not encrypted by the browser. Mitigations: per-user DB, deleted on sign-out, session in secure cookies. Mobile SQLite relies on OS device encryption.
8. Audit log and automation run history are read online (server-only data).
9. File uploads require a connection (metadata syncs offline; bytes upload when online).
10. `npm audit`: 3 moderate advisories inside Expo CLI dev tooling (not shipped in apps).
11. UI is English/LTR; Arabic/RTL not yet done.

## Recommended before go-live
- Run on real devices via EAS internal builds; accessibility pass with VoiceOver/TalkBack.
- Configure SMTP and test invitations/password reset on staging.
- Load-test pull with a realistic organization (10k tasks) and tune `pullLimit`.
- External penetration test of RLS policies (the pgTAP suite covers the designed cases).
