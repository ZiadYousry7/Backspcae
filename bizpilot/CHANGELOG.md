# Changelog

## [0.2.0] 2026-11-26: Visual redesign
- New "flight deck" identity: navy → teal gradients, gold highlights, custom BizPilot logo mark, soft elevated cards.
- Phosphor icon set (regular/bold/fill) across the app, mirrored automatically in Arabic.
- Motion: animated aurora backgrounds, count-up numbers, target progress ring, sparkline, staggered card/list entrances, press feedback, floating glass navigation bar with animated selection, cross-fading tabs, shared-axis page transitions. All looping motion stops when the device's "reduce motion" setting is on.
- Home rebuilt: hero header, quick actions, "today's recommendation" card from the Purchase Advisor, KPI grid.
- Welcome, Commercial Partner and Purchase Advisor screens redesigned.

## [0.1.0] 2026-11-26: First working build (Milestone 1 + core of 2 and 3.5)
Owner instruction "Make an application" taken as approval of the recommended defaults in DECISIONS.md.

### Added
- `bizpilot_calc`: deterministic pricing, discount/promo, invoice (none/exclusive/inclusive VAT), WAC, reorder + confidence, receivables. 28 tests.
- Flutter app (local/demo mode): onboarding, Arabic/English RTL, Command Center, sales/payments/returns/void, customers, products and stock adjustments, purchase orders with approval, finance P&L/aging/expenses, Purchase Advisor (draft POs, never auto-sent), discount check, settings. 15 tests.
- Demo business: 75 days of simulated distributor activity run through the real posting engine (so it reconciles).
- Supabase: tenancy/roles/permissions, RLS on all tables, composite tenant foreign keys, posting functions, audit log, append-only ledgers, isolation + posting tests.
- CI workflow, `.env.example`, ARB generator for translations.

### Changed
- ADR-005: posting functions are `SECURITY DEFINER` with explicit permission checks (instead of `SECURITY INVOKER`), so RLS can never silently filter rows mid-posting.
- Reorder engine: no urgency when stock + approved inbound already covers demand.

### Known gaps
- App not yet connected to Supabase (needs project + region decision D-13). Local data resets on restart.
- Server-side void/return RPCs, exports, stock counts, merchandising, AI chat, subscriptions: next milestones.

## [Milestone 0] 2026-11-26: Requirements & product decisions (awaiting approval)
- Added architecture proposal, MVP scope + screen inventory (~85 screens), calculation spec, build plan with risks and external dependencies.
- Added DECISIONS.md (21 open decisions with recommended defaults, 10 proposed ADRs) and ASSUMPTIONS.md.
- No application code yet; Milestone 1 starts after owner approval.
