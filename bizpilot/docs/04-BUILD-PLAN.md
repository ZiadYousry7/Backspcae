# 04 — Build Plan, Effort, Risks & External Dependencies (PROPOSED)

Effort is in **engineering weeks for 1 senior full-stack engineer working with a coding agent**. It is rough (±30%) and gets re-estimated at the end of each milestone.

## 1. Milestones

| # | Milestone | Key deliverables | Effort | Risk | Exit criteria (tests + demo) |
|---|---|---|---|---|---|
| 0 | Requirements & decisions | This doc set, ADRs, open decisions | done | — | **Owner approves decisions in `DECISIONS.md`** |
| 1 | Foundation | Repo + CI, Flutter app shell, design tokens (light/dark), Arabic/English + RTL, go_router guards, Supabase schema v1 (tenancy, roles, permissions, audit), RLS + cross-tenant tests, auth, create-business wizard, business switcher, demo-mode scaffold, `bizpilot_calc` package skeleton, `.env.example` | 2 wks | Low–Med | Sign up → create business → switch language → RLS tests green in CI |
| 2 | Core business | Products/units/conversions, stock ledger + WAC, adjustments, counts, sales invoices + posting, payments + allocations, returns/voids, customers, suppliers, POs, receiving, supplier bills/payments, expenses, accounts, transfers, numbering; full calc unit tests | 5 wks | **High** (posting correctness) | Scripted demo: buy → receive → sell → partial pay → return; ledger, AR/AP, stock, cash all reconcile in tests |
| 3 | Dashboard & reports | Command Center KPIs, charts, alerts, drill-down, management P&L, aging, core reports, CSV/PDF export, demo seed data | 2 wks | Med | Every KPI tile has a reconciliation test against source transactions |
| 3.5 | **Pilot advisors** | Purchase Advisor (reorder engine + draft PO + approval), discount/price calculator, confidence method | 1.5 wks | Med | Advisor outputs match test vectors; no PO leaves draft without approval |
| — | **PILOT RELEASE (MVP-1)** | Internal/TestFlight + Play internal track to 5–10 businesses | — | — | ≈ **10–11 weeks from start** |
| 4 | Merchandising | Outlets, territories, assignments, visit plans, visit flow, checklists, audits, photos (Storage), tasks, KPIs | 2.5 wks | Med (photos, connectivity) | Merchandiser sees only own outlets (RLS test); visit with photos end-to-end |
| 5 | Commercial intelligence (AI) | ai-gateway, provider abstraction, tool contracts, AI chat AR/EN, recommendation cards, promo planner, scenario builder, health insights, budgets/rate limits, logging, eval set | 3 wks | **High** (trust, cost) | Every AI number traceable to a tool result; prompt-injection tests; cost per query measured |
| 6 | Monetisation & hardening | Plans/entitlements server-side, RevenueCat integration, security review, performance, backups/PITR, analytics, QA plan execution, store listings, privacy labels, release checklist | 2.5 wks | Med–High (store review) | Store-review ready builds; entitlement tests; security checklist signed |
| | **Total to public launch** | | **≈ 18–19 wks** | | |

Each milestone ends with: tests green · demo steps · CHANGELOG entry · risks/next steps · **your approval**.

## 2. Top risks (C-level view)

| # | Risk | Impact | Mitigation | Owner decision |
|---|---|---|---|---|
| R1 | **Scope:** 14 modules before first user | Burn without learning | Pilot (MVP-1) at ~10 weeks | D-2 |
| R2 | **Wrong niche:** retail needs POS, barcode, offline. Distribution needs field ops + credit | Rework | Pick one beachhead | D-1 |
| R3 | **Garbage-in:** owners skip cost or expense entry, so margins and advice are wrong | Trust loss | Completeness badges, cost-missing alerts, import template, onboarding checklist | — |
| R4 | **AI cost vs ARPU:** EGP 199 ≈ USD 4 before store fees (FX assumed) | Negative gross margin on heavy users | Deterministic advisors first (AI cost = 0). Plan-level AI quotas. Measure before choosing model | D-9 |
| R5 | **Tenant data leak** via an RLS mistake | Existential | RLS on every table, CI cross-tenant suite, no service key in app, security review in M6 | — |
| R6 | **Egypt tax:** VAT-registered customers may expect ETA e-invoice/e-receipt | Lost deals / compliance confusion | Clear disclaimer; "not an ETA e-invoice"; integration in phase 2 | D-6 |
| R7 | **Store payment rules:** Apple/Google take 15–30% and restrict steering to web billing | Margin, review rejection | Entitlement abstraction; verify current policy before M6 | D-11 |
| R8 | **Connectivity:** field staff and shops lose signal | Lost visits/sales | Online-first + retry queue; offline sync in phase 2 if pilot shows need | D-4 |
| R9 | **Data residency:** no Supabase region in Egypt; PDPL cross-border rules | Legal exposure | Choose region with counsel input; DPA; data map | D-13 |
| R10 | **Liability on advice:** "AI told me to buy X" | Reputational/legal | Ranges + confidence + assumptions, human approval, ToS disclaimer, recommendation log | — |
| R11 | **Name/brand:** "BizPilot" may already be used by other apps/trademarks | Forced rename post-launch | Run trademark + store-name search before store listing | D-17 |
| R12 | **Arabic quality:** literal translation feels foreign | Adoption | Native Arabic copy review; Egyptian-friendly MSA; real RTL QA | D-15 |

## 3. AI unit economics (indicative, to be validated in M5)

Assumptions: a Pro tenant asks **60 AI questions/month**. Each question is about 2 model calls (tool loop), about 14K input tokens (≈ 9K cached) and 1.5K output tokens. List API prices as of Nov 2026. Store fee 15%. FX ≈ EGP 50 / USD (**to verify**).

| Model option | ≈ cost / question | ≈ cost / Pro tenant / month | Share of net Pro revenue (~USD 3.4) |
|---|---|---|---|
| Claude Opus 5.5 (highest quality, current default) | ~$0.05 | ~$3.1 | **~90%** |
| Claude Sonnet 5.5 | ~$0.026 | ~$1.6 | ~45% |
| Claude Haiku 5.5 | ~$0.0013 | ~$0.08 | ~2% |

**Implication:** the model is a pricing decision, not just a technical one. Recommendation: (1) MVP-1 advisors are deterministic, so they have **zero AI cost**. (2) Meter AI by plan from day one. (3) Choose the model in M5 from a BizPilot eval (quality vs cost on real Arabic/English questions), with routing configurable server-side and no app release needed to switch.

## 4. What I can do here vs. what needs your accounts

| Item | Here (this cloud container) | Needs you / external |
|---|---|---|
| All source code, SQL migrations, docs, CI workflows | ✅ | — |
| Flutter SDK, `flutter analyze`, unit + widget + golden tests | ✅ (SDK download reachable) | — |
| Postgres migrations + RLS/cross-tenant tests | ✅ (local Postgres 16 + Supabase auth shim) | — |
| Edge Function unit tests (TS) | ✅ (Node available) | — |
| Android APK/AAB build | ❌ Android SDK host blocked here | CI runner or allow `dl.google.com` in env network settings |
| iOS build / TestFlight | ❌ needs macOS + Xcode | Your Mac, GitHub macOS runner, or Codemagic |
| Full Supabase local stack (Docker) | ⚠️ Docker daemon not running; CLI download blocked | Your machine or CI |
| Supabase cloud projects (staging/prod) | — | **Supabase account + org owner (you)**, region choice |
| Auth emails in production | — | Custom SMTP (e.g. Resend/Postmark) + sending domain |
| Phone OTP (if chosen) | — | SMS provider account; per-SMS cost |
| AI provider | — | API key in Supabase secrets (never in app or repo) |
| Crash/analytics | — | Sentry + PostHog accounts (EU region) |
| App stores | — | Apple Developer (USD 99/yr), Google Play Console (USD 25 one-time), D-U-N-S for org account |
| Subscriptions | — | RevenueCat account, store products, tax/banking forms |
| Legal | — | Privacy policy, ToS, DPA, PDPL review, trademark search |
| Domain & support email | — | e.g. bizpilot.app or other (availability check needed) |

## 5. Milestone 1: exact plan once approved

1. Create `bizpilot/app` (Flutter), `packages/bizpilot_calc`, `supabase/` and `shared/test-vectors/`. Add `.gitignore`, `.env.example`, root CI workflow (path-filtered to `bizpilot/**`).
2. Design tokens: colours (deep navy primary, neutral surfaces, green/amber/red semantic **plus icon + label**, never colour alone), type scale (Arabic: IBM Plex Sans Arabic or Noto Kufi; Latin: Inter), spacing, radii, elevation, dark mode.
3. l10n: ARB `en`/`ar`, numeral style setting, `Directionality` from locale, RTL golden tests for core widgets.
4. Router: auth guard → onboarding guard → role-based shell.
5. SQL v1: `businesses`, `business_members`, `roles`, `permissions`, `role_permissions`, `invitations`, `user_profiles`, `business_settings`, `audit_log`, `document_sequences`; helper functions `my_business_ids()` and `has_permission()`; RLS; cross-tenant test suite.
6. Auth screens A1–A5, business wizard A6, checklist A7 (static), switcher A10.
7. CI: analyze, test, SQL tests, secret scan. Docs: ADRs, CHANGELOG, run instructions.
