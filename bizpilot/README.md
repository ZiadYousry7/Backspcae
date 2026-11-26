# BizPilot

> "Your business. One dashboard."
> A mobile-first business management + commercial intelligence app for small and medium businesses (Android, iOS, web preview). Arabic (RTL) and English.

## Status (2026-11-26)

| Area | State |
|---|---|
| Milestone 0: architecture, scope, calc spec, decisions | ✅ Done (`docs/`, `DECISIONS.md`) |
| **Calculation engine** `packages/bizpilot_calc` | ✅ Margin/markup, discount break-even, invoice totals (3 VAT modes), WAC, reorder engine with computed confidence, aging. 28 unit tests |
| **Flutter app** `app/`, local/demo mode | ✅ Onboarding, Arabic/English + RTL, dashboard, sales (draft → confirm → pay → return/void), customers, inventory and adjustments, purchasing (draft → approve → receive → pay), finance (accounts, management P&L, aging, expenses), **Purchase Advisor**, **Discount & price check**, settings. 15 ledger/widget tests |
| **Supabase backend** `supabase/` | ✅ Schema, RLS on every table, posting functions (confirm sale, payment, PO create/approve/receive, stock adjust, expense), audit log, append-only ledgers. Isolation and posting tests pass on PostgreSQL 16 |
| CI | ✅ `.github/workflows/bizpilot.yml`: calc tests, analyze + app tests, DB tests, secret scan |
| App ↔ Supabase wiring (login, cloud sync) | ⏳ Next. Needs your Supabase project (D-13 region) |
| Server-side returns/void RPCs, CSV/PDF export, stock counts | ⏳ Milestone 2/3 remainder |
| Merchandising (M4), AI chat (M5), subscriptions (M6) | ⏳ Planned |

Until cloud sync is connected, the app runs in **local mode**: data lives in memory on the device and resets on restart (a banner says so).

## Screenshots

`docs/screenshots/`: welcome (AR), home (EN/AR), Commercial Partner (EN), Purchase Advisor (AR), captured from the real app at phone size.

## Try it

```bash
# Flutter 3.50.x stable
cd bizpilot/app
flutter pub get
flutter run                 # Android/iOS device or simulator
flutter run -d chrome       # web preview
```

Shareable demo links (web build): `/?demo=en` or `/?demo=ar` open the demo business directly.

Live preview (private claude.ai page, share it from its Share menu): https://claude.ai/artifact/1ZMkMWE8jC9qMTEXCfvQfZ. Rebuild it with `app/tool/package_preview.sh <dir>`.

## Test

```bash
cd bizpilot/packages/bizpilot_calc && dart test        # calc engine
cd bizpilot/app && flutter analyze && flutter test      # app
bizpilot/supabase/tests/run_local.sh                    # schema + RLS + posting (needs PostgreSQL 15+)
```

## Layout

```
bizpilot/
  app/                    Flutter app (feature-first: core/, data/, state/, shared/, features/)
    tool/l10n_strings.py  All UI strings, English + Arabic side by side → tool/gen_arb.py
  packages/bizpilot_calc/ Pure-Dart deterministic calculations
  supabase/
    migrations/           Tenancy + RLS, core tables, posting functions
    tests/                Supabase shim + isolation/posting tests + runner
  docs/                   Architecture, MVP scope, calculation spec, build plan
  DECISIONS.md · ASSUMPTIONS.md · CHANGELOG.md · .env.example
```

## Disclaimers (also shown in the app)

- Management reporting, **not** statutory accounting or tax filing.
- Invoices are **not** Egyptian Tax Authority e-invoices or e-receipts.
- Advice is an estimate with stated assumptions and confidence, never a guarantee. BizPilot never sends orders, payments or messages by itself.
