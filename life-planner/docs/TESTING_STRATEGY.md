# Testing Strategy

| Layer | Tool | Runs against | Command |
|---|---|---|---|
| Database security & workflows | pgTAP | **real local Supabase** (Postgres 17 + Auth) | `npm run test:db` |
| Business logic (core) | Vitest | pure TS | `npm run test -w @lp/core` |
| Sync engine | Vitest | in-memory store + fake transport (conflicts, retries, restart) | same |
| Sync end-to-end | Vitest | core engine → **real** Supabase via supabase-js (two devices) | `npm run test:integration` |
| Web UI journeys | Playwright | Next.js app + local Supabase | `npm run test:e2e -w @lp/web` |
| Static | `tsc --noEmit`, ESLint | all workspaces | `npm run typecheck`, `npm run lint` |
| Build | `next build` | web | `npm run build` |

## Coverage matrix (requirement → test)
| Requirement | Test |
|---|---|
| Personal data invisible to org owner/manager | `01_security` |
| Ownership spoofing impossible | `01_security`, `03_sync` |
| Org isolation, role escalation blocked | `01_security` |
| Task field governance (assignee vs manager) | `01_security` |
| Currency never mixed | `01_security`, core finance tests |
| NPD fixed stages, no skip, gates, rework | `02_npd_lifecycle` |
| Approvals: self-approval, authorization, immutability, reasons | `02_npd_lifecycle` |
| Approved formula/costing locks | `02_npd_lifecycle`, `03_sync` |
| Offline idempotency, merge, conflicts, lww, rejection, tombstones, RLS pull | `03_sync` |
| Offline-created task appears on second device | sync integration test |
| Costing/margin, planning, unit conversion | core npd tests |
| Habit streaks, goal progress, task suggestions, scheduling conflicts | core tests |
| Responsive layouts (mobile/tablet/desktop) | Playwright viewport projects |

## Limits
* iOS/Android device testing requires a Mac/Xcode or physical devices — not available in this environment;
  mobile code is type-checked and shares the tested core.
* Email/push delivery needs provider accounts; outbox rows are tested instead.
