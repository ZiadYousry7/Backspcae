# 01 — Architecture (Milestone 0, PROPOSED)

Status: **Proposed. Not yet approved.** Items marked **[D-x]** are open decisions (see `../DECISIONS.md`).

---

## 1. What BizPilot is (my understanding)

BizPilot is a multi-tenant, bilingual (Arabic RTL / English LTR) mobile SaaS. It covers three layers:

1. **System of record**: sales, purchases, stock, cash, customers, suppliers, field visits. Every money or stock event is an immutable, auditable ledger entry.
2. **System of insight**: a dashboard and reports that reconcile exactly to that ledger.
3. **System of advice**: an "AI Commercial Partner". Deterministic engines do the math (reorder quantities, discount break-even, cash forecast). The LLM only interprets, explains and drafts. A human always approves any action.

What sets it apart: it connects operations to commercial decisions (*what to buy, how much, when, at what discount*) for SMBs that today use notebooks, WhatsApp and Excel.

The core design principle: **the ledger is the truth. Calculations are deterministic code. AI is the narrator, never the calculator, and never the actor.**

---

## 2. System overview

```
┌──────────────────────── Flutter app (iOS / Android) ────────────────────────┐
│ Presentation (widgets, design tokens, RTL)  ←  Riverpod providers           │
│ Domain (entities, use-cases)   bizpilot_calc (pure Dart, instant scenarios) │
│ Data (repositories → Supabase client; local cache later via Drift)          │
└───────────────┬───────────────────────────────────────────┬─────────────────┘
                │ HTTPS (user JWT)                          │ HTTPS (user JWT)
┌───────────────▼──────────────── Supabase ─────────────────▼─────────────────┐
│ Auth (email/password; OTP later)                                            │
│ PostgreSQL                                                                  │
│   • tables with business_id + RLS on every tenant row                       │
│   • posting RPCs (confirm sale, receive goods, record payment, return …)    │
│     = one DB transaction each, permission-checked, idempotent               │
│   • reporting views/functions (dashboard reconciles to ledger by design)    │
│   • audit_log triggers                                                      │
│ Storage (private buckets, path = {business_id}/…, signed URLs)              │
│ Edge Functions (Deno/TS)                                                    │
│   • ai-gateway  → LLM provider (server-side key, budgets, logging)          │
│   • exports (CSV/XLSX/PDF large jobs), billing webhooks, scheduled jobs     │
└─────────────────────────────────────────────────────────────────────────────┘
          │ server-side only
          ▼
  LLM provider (abstracted; default Anthropic Claude [D-9]) · Sentry · PostHog · RevenueCat (M6)
```

---

## 3. Technology choices and tradeoffs

| Area | Recommendation | Why | Main alternative / tradeoff |
|---|---|---|---|
| Mobile | **Flutter (stable channel, latest; 3.50.x at time of writing) + Dart 3** | One codebase, strong RTL, pixel-consistent UI in code | React Native: larger hiring pool, but this prompt specifies Flutter |
| State | **Riverpod** (latest stable, `riverpod_generator` optional) | Compile-safe dependency injection, testable without widgets, async states built in (`AsyncValue` = loading/error/data maps 1:1 to our UX rules), scoped overrides for tenant/business | Bloc: more boilerplate and ceremony. Provider: too thin for this scope |
| Routing | **go_router** | Officially maintained, deep links, redirect guards (auth, onboarding, role), ShellRoute for bottom nav | auto_route: codegen-heavy |
| Backend | **Supabase** (Postgres, Auth, Storage, Edge Functions, RLS) | Real Postgres (transactions, constraints, views) is exactly what a ledger needs. RLS gives tenant isolation at the DB layer, not just in app code | Firebase: no relational integrity or transactions across collections, so it is a poor fit for accounting-like data |
| Money/qty | **`numeric(18,4)` in DB; `decimal` package in Dart; never `double`** | Floating point causes cent drift in totals and margins | Integer minor units: fine for money but awkward for fractional quantities (kg, unit conversions) |
| Business logic placement | **Posting & reporting in SQL; pure math in `bizpilot_calc` (Dart) + TS mirror for AI tools, both validated by shared JSON test vectors** [D-12] | Atomic posting can't be split client-side. Sliders need instant math. AI tools need server-side math | Single implementation in SQL only: simpler, but scenario sliders would make network round-trips |
| Charts | **fl_chart** | MIT license, mature, customizable, works RTL | Syncfusion: richer, but commercial license |
| i18n | **Flutter gen-l10n (ARB) + intl** | Official path; plurals/gender; locale-aware number/date/currency | easy_localization: simpler but less type-safe |
| Local cache / offline | **MVP: online-first + in-memory cache. Architect repositories so Drift/PowerSync can be added** [D-4] | Offline sync for a ledger is the single largest complexity multiplier | Offline-first from day 1: +4–6 weeks and conflict-resolution rules for financial docs |
| Crash reporting | **Sentry** (EU region or self-host) behind `CrashReporter` interface | Privacy controls, PII scrubbing, Flutter + Deno SDKs | Firebase Crashlytics: free, but Google-tied |
| Product analytics | **PostHog** (EU cloud) behind `Analytics` interface, opt-in, no PII in events | Self-hostable, feature flags included | Firebase Analytics |
| Subscriptions | **Server-side entitlements table is the truth**; store purchases via **RevenueCat** adapter in M6 | Handles iOS/Android receipts, grace periods, refunds; we only consume webhooks | Direct StoreKit/Play Billing: more code, more edge cases |
| AI | **Provider-agnostic `LlmProvider` interface in `ai-gateway` Edge Function**; default Anthropic Claude with tool use + structured outputs [D-9] | Secrets server-side, budgets per tenant, full logging | Calling LLM from device: unacceptable (key exposure, no budget control) |
| Exports | Small (≤ 5k rows): on-device (`pdf`, `excel` packages). Large: Edge Function job → Storage → signed link | Keeps MVP simple | All server-side: more infra in MVP |
| CI | GitHub Actions: `flutter analyze`, `flutter test`, calc tests, SQL migration + RLS tests on ephemeral Postgres, secret scan | Prevents tenant-leak regressions | — |

---

## 4. App structure (Flutter)

```
app/lib/
  core/        design tokens, theme (light/dark), l10n, router, money/decimal utils,
               error model, result types, permission guard, analytics/crash interfaces
  shared/      reusable widgets: KpiTile, MoneyText, StatusChip, EmptyState, ErrorState,
               LoadingSkeleton, FilterBar, DateRangePicker, ConfirmSheet, FormFields
  features/
    auth/ onboarding/ business/ dashboard/ sales/ customers/ inventory/ purchasing/
    suppliers/ finance/ reports/ merchandising/ ai_partner/ settings/ billing/
      each = data/ (repo + DTOs) · domain/ (entities, use-cases) · presentation/ (screens, controllers)
```

Rules: no Supabase calls from widgets. Every screen has loading, empty, error and success states. Every string goes through l10n. Directional layout uses `EdgeInsetsDirectional` and `AlignmentDirectional` only.

---

## 5. Where the truth lives (most important section)

| Concern | Lives in | Guarantee |
|---|---|---|
| Stock on hand | `stock_movements` ledger (append-only). `stock_balances` maintained by the posting RPC in the same transaction, plus a nightly reconcile check | Ledger sum = balance, always; drift is an alert |
| Revenue, COGS, margin | `sales_invoice_lines` with **cost snapshot at posting** | Historical margins don't change when cost changes later |
| Cash | `account_transactions` (append-only); balances derived | Payments ≠ revenue (separate event types) |
| Receivables / payables | Invoices minus `payment_allocations` | One payment can settle many invoices; partials supported |
| Document numbers | `document_sequences` row-locked per business + doc type; number assigned **at confirmation**, not at draft | Gapless posted invoice numbers [D-16] |
| Corrections | Void / reversal documents only. **No DELETE on posted records** (enforced by RLS + trigger) | Full audit trail |
| KPIs | SQL reporting functions over the ledger | Dashboard reconciles to source by construction; tested |
| Commercial math | `bizpilot_calc` + TS mirror, both tested against `shared/test-vectors/*.json` | Identical results on device and in AI tools |

Posting RPC pattern (each one): `SECURITY DEFINER` with pinned `search_path` → explicit `has_permission(business_id, 'sales.post')` → lock the document → validate state transition → write ledger rows → update balances → assign number → write `audit_log` → return the posted document. Idempotency key from the client prevents double-posting on retry or double-tap.

---

## 6. Data model outline (to be finalised in M1/M2 migrations)

Conventions: `uuid` PKs. `business_id uuid not null` on every tenant row. `created_at/by` and `updated_at/by`. Soft-delete (`archived_at`) **only for master data** (products, customers, suppliers). Posted documents use a `status` state machine. Money and quantities are `numeric(18,4)`. Currency: one per business in MVP [D-7].

| Domain | Tables |
|---|---|
| Tenancy & access | `businesses`, `business_members` (user, business, role, status), `roles`, `permissions`, `role_permissions`, `invitations`, `user_profiles` |
| Catalog | `categories`, `units`, `products`, `product_units` (explicit conversions, e.g. 1 case = 24 pcs), `product_barcodes`, `price_history` |
| Inventory | `locations` (1 default in MVP), `stock_movements` (type: opening, purchase_receipt, sale, sale_return, purchase_return, damage, adjustment, count_variance, transfer_in/out), `stock_balances`, `cost_layers`/WAC state, `stock_counts`, `stock_count_lines`, `batches` (optional, expiry) |
| Sales | `sales_invoices` (draft → confirmed → partially_paid/paid → voided), `sales_invoice_lines`, `sales_returns`, `sales_return_lines` |
| Money | `cash_accounts` (cash/bank/wallet/card clearing), `account_transactions`, `payments` (in/out), `payment_allocations`, `transfers`, `payment_methods` |
| Purchasing | `suppliers`, `supplier_products` (MOQ, pack size, lead time, last price), `purchase_orders`, `purchase_order_lines`, `goods_receipts`, `goods_receipt_lines`, `supplier_bills`, `supplier_bill_lines` |
| Finance | `expense_categories`, `expenses`, `other_income`, `recurring_rules` |
| CRM | `customers`, `customer_contacts`, `customer_tags`, `customer_notes`, `follow_ups`, `customer_prices` (optional) |
| Merchandising | `outlets`, `territories`, `staff_assignments`, `visit_plans`, `visits` (check-in/out, optional geo with consent), `checklist_templates`, `checklist_items`, `visit_answers`, `store_audits`, `store_audit_lines` (sku, available, facings, price_ok, promo_ok), `visit_photos`, `tasks` (open → assigned → in_progress → resolved) |
| AI | `ai_conversations`, `ai_messages`, `recommendations` (type, status: proposed/approved/rejected/expired), `recommendation_snapshots` (inputs JSON, assumptions, model + version, confidence + method), `ai_usage` (tokens, cost, per business/day) |
| Platform | `plans`, `plan_entitlements`, `subscriptions`, `usage_counters`, `audit_log`, `attachments`, `document_sequences`, `consents`, `export_jobs`, `business_settings` (tax mode, negative-stock policy, rounding, week start, numerals) |
| SaaS metrics (internal, not tenant-facing) | `saas_assumptions` (editable, labelled scenario inputs from the owner's Excel model), `saas_metric_snapshots` (MRR, ARR, churn, ARPU, CAC, LTV computed from real data, never from projections) |

---

## 7. Security & privacy

- **Tenant isolation:** every tenant table has RLS policies of the form `business_id in (select my_business_ids())` plus write checks `has_permission(business_id, '<perm>')`. Helper functions are `SECURITY DEFINER`, `STABLE`, with `search_path` pinned. **CI runs cross-tenant tests**: user A must get 0 rows and a write failure on every table of business B.
- **Storage:** private buckets, path prefix `{business_id}/{entity}/{id}`, storage RLS checks membership. Access via short-lived signed URLs.
- **Edge Functions** use the *caller's JWT* (RLS applies). The service role is used only by scheduled/system jobs and is never shipped to the app.
- **Secrets:** `.env` locally (git-ignored), `.env.example` committed, Supabase secrets in deploy. CI secret scan.
- **Audit:** trigger-based `audit_log` (who, when, before/after JSON) on financial and permission tables.
- **Least privilege:** default role matrix in `02-MVP-SCOPE.md`. Stock adjustments, voids, price changes and approvals are separate permissions.
- **Privacy:** location is opt-in, only at check-in/out, and never tracked in the background. Photo retention is configurable. Customer export and delete workflows. AI opt-out per business. Data minimisation in AI prompts (IDs/aggregates, not customer PII, unless needed).
- **Compliance flags:** Egypt PDPL (Law 151/2020) on cross-border data transfer, since Supabase has no Egypt region [D-13]. Apple/Google subscription rules [D-11]. ETA e-invoicing is out of scope [D-6].

---

## 8. AI Commercial Partner design

```
User question / scheduled insight job
   → ai-gateway (auth, consent check, plan quota, rate limit, cache lookup)
   → LLM with a fixed tool allow-list:
        READ  : get_sales_summary, get_product_metrics, get_stock_position,
                get_supplier_terms, get_cash_position, get_due_payments, get_visit_kpis
        CALC  : calc_reorder, calc_discount_scenario, calc_promo, calc_cash_forecast
                (deterministic; the LLM receives results, never computes them)
        DRAFT : draft_purchase_order, draft_price_change, draft_task
                (create records in status=draft only; human approval required)
   → structured output: {summary, recommendation, quantities_from_tools, assumptions[],
                         data_sources{tables, date_range}, missing_inputs[], risks[],
                         confidence{label, score, method}, actions[] (draft ids)}
   → recommendation + snapshot logged (inputs, model, version, tokens, cost)
   → user approves/rejects → outcome tracked when measurable
```

**Confidence is computed, not generated.** Score = weighted combination of (a) history coverage (days of sales data vs. 90-day target), (b) input completeness (cost, lead time, MOQ present), (c) backtest forecast error (WAPE on the last 4 weeks). Thresholds give High / Medium / Low. The method text ships with every recommendation.

**Prompt-injection defence:** user notes, files and supplier text are passed as quoted data blocks. Tools are read/calc/draft only. No tool can send, pay, delete or publish. Cross-tenant access is impossible because tools run under the caller's JWT and RLS.

**Cost control:** per-plan monthly AI quota, per-business daily cap, response caching for identical insight requests, prompt caching for system/tool definitions, and model routing configurable server-side [D-9].

---

## 9. Environments

| Env | Purpose | Data |
|---|---|---|
| local | Developer machine / CI: Postgres + Supabase CLI stack | Seed/demo data |
| staging | Pilot testing, store review builds | Demo + pilot tenants |
| production | Live | Real tenants; PITR backups on |

Migrations are applied only through CI (`supabase db push`). No manual schema edits in production.
