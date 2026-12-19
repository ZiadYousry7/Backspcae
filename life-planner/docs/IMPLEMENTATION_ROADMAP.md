# Implementation Roadmap

Status legend: ✅ done & tested · 🟡 partial · ⬜ not started. Updated at the end of every phase.

| Phase | Scope | Status |
|---|---|---|
| 1 | Requirements, architecture, DB schema, RLS, sync RPCs, security model, DB tests | ✅ |
| 2 | Monorepo, design tokens, core package, auth, navigation shell | ✅ |
| 3 | Personal dashboard, tasks (10 views), projects, goals | ✅ |
| 4 | Work management, meetings, collaboration, permissions UI | ✅ |
| 5 | NPD lifecycle & stage-gate UI | ✅ |
| 6 | Samples, formulations, costing, approvals, forecast/warehouse/procurement planning | ✅ |
| 7 | Finance, fitness, travel, habits, reading, learning, journal, pixels, dates | ✅ |
| 8 | Offline DB + sync engine wired into web (IndexedDB) and mobile (SQLite) | ✅ |
| 9 | Notifications, scheduled jobs, reports, analytics, exports, admin, audit | ✅ (email/push need providers) |
| 10 | Native mobile app, E2E, QA, deployment docs | 🟡 mobile = daily-use subset; device testing pending |

Final status: see `FEATURE_COMPLETION_MATRIX.md` and `QA_REPORT.md` (191 automated tests passing).

Note: the sync engine was designed in Phase 1 and the server side is implemented and tested in Phase 1
(per the "design sync early" rule), so UI phases build on local-first data from day one.

## Future roadmap (post v1)
0. Mobile parity: goals, habits management, fitness, travel, reading, NPD workspace editing, attachments
1. Apple Health / Health Connect adapters (native modules + entitlements)
2. Remote push via Expo Push Service; email via Resend/SMTP worker draining `notification_outbox`
3. ERP integration (purchase recommendations → ERP PR, actual sales import)
4. Arabic UI + RTL
5. Scheduled PDF reports by email (pg_cron overdue/escalation/reminder jobs are done)
6. Shared family workspace (opt-in) for trips/birthdays
