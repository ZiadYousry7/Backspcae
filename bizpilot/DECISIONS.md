# DECISIONS

Two parts: **(A) open decisions that need an owner answer**, and **(B) architecture decision records (ADRs)**.
Status values: `OPEN` · `PROPOSED` (default chosen, awaiting approval) · `APPROVED` · `REJECTED` · `SUPERSEDED`.

---

## A. Open decisions (owner answer needed before / during Milestone 1)

**Status 2026-11-26:** the owner said "Make an application", which was taken as approval of the **Recommended** defaults below so building could start. Every item stays open to change. D-13 (data region), D-17 (name search), D-18 (dedicated repo) and D-21 (account ownership) still need an explicit owner action before cloud launch.

| ID | Decision | Options | Recommended default | Why it matters | Needed by |
|---|---|---|---|---|---|
| **D-1** | **Beachhead niche** | Retail/mini-market · Wholesale/distribution (FMCG) · Small brands/online · Services | **Wholesale/distribution + small FMCG brands (Egypt)** | Retail needs POS, barcode and offline, and has lower willingness to pay. Distribution uses credit sales, purchasing, field merchandising and AI purchasing, which is our differentiator, and fits the EGP 499 Business plan | M1 (onboarding types) |
| **D-2** | MVP shape | Full 14-module MVP · **Pilot MVP-1 then MVP-2** | **Pilot MVP-1 (~10–11 wks) → MVP-2** | Real users 2× sooner; de-risks AI and merchandising investment | M1 |
| D-3 | POS fast-sale screen | MVP-1 · Phase 2 | **Phase 2** (unless D-1 = retail) | Distribution invoices are multi-line, credit-based, not checkout-speed | M2 |
| **D-4** | Offline | Online-first · Offline-first | **Online-first + retry queue; repositories built offline-ready** | Offline sync of financial docs adds ~4–6 wks and conflict rules | M1 |
| D-5 | Revenue recognition | Accrual (invoice date) · Cash | **Accrual for P&L + separate cash view** | Avoids double counting and matches how owners think about "sales" | M2 |
| **D-6** | ETA e-invoice / e-receipt | In MVP · Phase 2 · Never | **Phase 2, with an in-app disclaimer** | Legal clarity for VAT-registered customers | M2 |
| D-7 | Currency | Single per business · Multi-currency | **Single per business (EGP default, any ISO currency selectable)** | Multi-currency affects every report | M1 |
| D-8 | Inventory valuation | Moving weighted average · FIFO | **Moving WAC** | Simple, stable, standard for SMB management reporting | M2 |
| D-9 | AI provider & model | Opus 5.5 · Sonnet 5.5 · Haiku 5.5 · other provider | **Decide in M5 after eval; configurable server-side; AI quota per plan from day one** | Opus-tier at current ARPU ≈ 90% of net Pro revenue for active users (see build plan §3) | M5 |
| D-10 | Negative stock | Block · Allow + flag | **Block by default; owner can allow + flag** | Protects ledger integrity | M2 |
| D-11 | Subscription billing route | Store IAP only · IAP + web billing (Paymob/Fawry/InstaPay) · Pilot free | **Pilot free → IAP via RevenueCat; web billing only where store rules allow (verify at M6)** | 15–30% fees; anti-steering rules; review rejection risk | M6 |
| D-12 | Calc implementation | Dart + TS mirror (shared vectors) · SQL only | **Dart for UI + TS mirror for AI tools, gated by shared test vectors** | Instant sliders + safe server-side math | M1 |
| **D-13** | Data region / residency | EU (Frankfurt) · Middle East · other | **Pick with counsel; default Frankfurt for latency + GDPR-grade baseline** | Egypt PDPL cross-border transfer rules (verify current executive regulations) | M1 (project creation) |
| D-14 | Login method | Email+password · + Phone OTP · + Google/Apple sign-in | **Email+password in MVP-1; phone OTP in MVP-2** | Egypt users prefer phone; SMS costs money per login | M1 |
| D-15 | Arabic style & numerals | MSA · Egyptian colloquial · numerals Western (0-9) / Eastern (٠-٩) | **Simple MSA UI copy, Western digits default, Eastern digits as a setting; native reviewer** | Adoption and trust | M1 |
| D-16 | Invoice numbering | Gapless per doc type · Free | **Gapless, assigned on confirmation, prefix per business** | Auditability; drafts don't burn numbers | M2 |
| D-17 | Product name | Keep "BizPilot" · Rename | **Run trademark + App Store/Play name search now** | A rename after launch is expensive | Before M6 |
| **D-18** | Repository | Folder in this repo (`Backspcae/bizpilot`) · Dedicated repo | **Dedicated repo before M1** (this repo also contains Mafaza PMS) | Clean CI, secrets, permissions, history | M1 |
| D-19 | Calendar defaults | Week start Sat/Sun/Mon · Fiscal year | **Week starts Saturday (Egypt), fiscal year Jan–Dec, configurable** | Dashboard "this week" correctness | M1 |
| D-20 | Plans & limits | Free / Pro EGP 199 / Business EGP 499 (hypothesis) | **Keep as hypothesis; enforce limits server-side; validate price in pilot (Van Westendorp + willingness-to-pay interviews)** | Pricing is a research output, not an input | M6 |
| D-21 | Account ownership | Who owns Supabase org, Apple/Google accounts, domain | **Company-owned accounts (not personal), 2+ admins, hardware 2FA** | Business continuity / investor diligence | Before staging |

---

## B. Architecture decision records

| ADR | Title | Status | Decision | Consequences |
|---|---|---|---|---|
| ADR-001 | Mobile framework | ACCEPTED | Flutter + Dart, single codebase iOS/Android | Strong RTL + custom UI; web/desktop possible later |
| ADR-002 | Backend platform | ACCEPTED | Supabase (Postgres, Auth, Storage, Edge Functions) | Relational integrity + RLS; Postgres stays portable (avoid Supabase-only features where possible) |
| ADR-003 | State management | ACCEPTED | Riverpod | Testable providers; `AsyncValue` maps to loading/error/data |
| ADR-004 | Routing | ACCEPTED | go_router with redirect guards + role-based ShellRoutes | Deep links; centralised access rules |
| ADR-005 | Source of truth | ACCEPTED (amended) | Append-only ledgers (stock, account transactions, payments) enforced by triggers; posting RPCs run in single transactions as `SECURITY DEFINER` with explicit `has_permission` checks; no DELETE on posted docs | Reconciliation by construction; corrections via reversal docs; RLS cannot silently drop rows mid-posting |
| ADR-006 | Money & quantities | ACCEPTED | `numeric(18,4)` + Dart `Decimal`; half-away-from-zero at line level; largest-remainder allocation | No float drift; deterministic totals |
| ADR-007 | Multi-tenancy | ACCEPTED | Shared schema, `business_id` on every tenant row, RLS via `my_business_ids()` / `has_permission()`; CI cross-tenant tests | Isolation enforced in DB, not only app |
| ADR-008 | AI architecture | PROPOSED | Server-side `ai-gateway`; provider interface; tool allow-list (read / calc / draft only); structured output; computed confidence; full logging; budgets | LLM can't do authoritative math or external actions |
| ADR-009 | Entitlements | ACCEPTED | Server-side `plans` / `subscriptions` / `usage_counters` are truth; store receipts via RevenueCat webhooks | Client can't unlock features; switch providers without app change |
| ADR-010 | Observability | PROPOSED | Sentry (crash/perf) + PostHog (opt-in analytics) behind interfaces; no PII in events | Swappable providers; privacy by default |
| ADR-011 | Local-mode persistence | ACCEPTED | Whole ledger saved as versioned JSON (`schema: 1`) in SharedPreferences after every successful posting; stock balances rebuilt from movements on load, never trusted from the file; backup = the same JSON | Survives restarts with zero setup; one format for save, backup and restore; replaced by Supabase sync later (kept as offline cache) |
| ADR-012 | Sharing & exports without a server | ACCEPTED | Invoice PDF generated on the device (`pdf` + IBM Plex Sans Arabic, RTL); WhatsApp via `wa.me` link (user presses send); CSV with UTF-8 BOM so Excel shows Arabic; every share has a Copy fallback | Works offline and in restricted web viewers; nothing is sent automatically |
| ADR-013 | Error reporting before Sentry | ACCEPTED | Last 30 errors kept on the device and shown in More → Report a problem (copy to support) | No third-party SDK or consent needed yet; Sentry per ADR-010 when cloud ships |
| ADR-014 | Cloud sync model | ACCEPTED | **Ordered operation log** per business (`ledger_ops`), written only by `push_ops()` which checks the sender's role per op kind; every device replays the log in server order with the same deterministic ledger code (local-first: instant and offline, queued, idempotent by op id; device-chosen row ids; ops that fail on replay fail identically everywhere and are reported to their author). Supersedes the client-write path of ADR-005: the relational posting tables stay in the schema for a later server-side reporting projection | One code path for local and cloud; offline sales; identical books on every device with one gapless invoice series; permissions enforced server-side; append-only history. Trade-off: business rules run on devices (the server checks permissions and order, not stock), so all devices must run compatible app versions; a newer op kind stops replay with "update the app" instead of guessing |
| ADR-015 | Sign-in | ACCEPTED | Email one-time code (Supabase Auth OTP), no passwords, no SMS | Free, no SMS cost, works on every phone; phone-number OTP can be added later with an SMS provider. In-app account deletion (store requirement) via `delete_my_account()` |
| ADR-016 | Automatic updates | ACCEPTED | Live sync via Supabase Realtime on `ledger_ops` inserts (30 s poll as fallback); database via `supabase db push` in CI after tests; app via Shorebird code push (patch every merge, store release when native code or version changes); owner-controlled `app_config.min_build` / `latest_build` gate | No manual steps after setup; fixes reach phones without store review; old builds can't sync on stale rules (pairs with ADR-014's same-version requirement). Code push only changes Dart code, within store rules |
