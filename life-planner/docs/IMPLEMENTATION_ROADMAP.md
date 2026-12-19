# Implementation Roadmap

Status legend: ✅ done & tested · 🟡 partial · ⬜ not started. Updated at the end of every phase.

| Phase | Scope | Status |
|---|---|---|
| 1 | Requirements, architecture, DB schema (6 migrations), RLS, sync RPCs, security model, 97 DB tests | ✅ |
| 2 | Monorepo, design tokens, core package, auth, navigation shell | see README status |
| 3 | Personal dashboard, tasks, projects, goals | |
| 4 | Work management, collaboration, permissions UI | |
| 5 | NPD lifecycle & stage-gate UI | |
| 6 | Samples, costing, approvals, forecasting UI | |
| 7 | Finance, fitness, travel, habits, reading, journal | |
| 8 | Offline DB + sync engine wired into apps | |
| 9 | Notifications, reports, analytics, exports | |
| 10 | Mobile integration, E2E, optimization, deployment | |

Note: the sync engine was designed in Phase 1 and the server side is implemented and tested in Phase 1
(per the "design sync early" rule), so UI phases build on local-first data from day one.

## Future roadmap (post v1)
1. Apple Health / Health Connect adapters (native modules + entitlements)
2. Remote push via Expo Push Service; email via Resend/SMTP worker draining `notification_outbox`
3. ERP integration (purchase recommendations → ERP PR, actual sales import)
4. Arabic UI + RTL
5. Scheduled PDF reports by email; pg_cron jobs for overdue/escalation sweeps
6. Shared family workspace (opt-in) for trips/birthdays
