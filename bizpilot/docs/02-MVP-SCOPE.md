# 02 — MVP Scope, Screen Inventory & User Flows (PROPOSED)

## 1. Recommendation: split the proposed MVP into two releases

The 14-module MVP in the brief is roughly 6 months of work. That is too long before real users touch it.
**Recommendation [D-2]:** ship a **Pilot (MVP-1)** to 5–10 real businesses, then **MVP-2**.

| Module | MVP-1 Pilot | MVP-2 | Phase 2+ |
|---|:-:|:-:|:-:|
| Auth, business setup, roles, Arabic/English, RLS | ✅ | | |
| Products, categories, units & conversions | ✅ | | |
| Stock ledger, adjustments, stock counts | ✅ | | |
| Sales invoices, partial payments, returns, voids | ✅ | | |
| Customers + receivables aging | ✅ | | |
| Suppliers, POs, receiving, supplier payments, payables | ✅ | | |
| Expenses, cash/bank/wallet accounts, transfers | ✅ | | |
| Command Center dashboard + core reports + CSV/PDF export | ✅ | | |
| **Purchase Advisor** (deterministic reorder engine + draft PO + approval) | ✅ | | |
| **Discount / price scenario calculator** (deterministic) | ✅ | | |
| Demo mode / sample data, onboarding checklist, import template (CSV) | ✅ | | |
| Merchandising (outlets, visits, checklists, photos, tasks, KPIs) | ⚠️ *only if niche = distribution* [D-1] | ✅ | |
| AI chat ("Ask BizPilot"), AI explanations of recommendations | | ✅ | |
| Promotion planner, scenario builder (Base/Cons/Aggr), business health insights | | ✅ | |
| Subscriptions / in-app purchase | Free pilot, manual plan flags | ✅ | |
| XLSX export, recurring expenses, cash forecast | | ✅ | |
| POS fast-sale screen, barcode scanning | [D-3] | | ✅ |
| Offline-first, multi-branch, transfers between locations | | | ✅ |
| Route optimisation, maps, AI image shelf audit | | | ✅ |
| ETA e-invoice integration, payroll, full double-entry accounting | | | ✅ |

The advisors (purchase and discount) are in MVP-1 because they are the differentiator. Without them BizPilot is "another POS". They are deterministic, so they are cheap and safe to ship early. The LLM layer then *explains* them in MVP-2.

---

## 2. Navigation model

**Owner / admin / manager / finance: bottom nav**
`Home` · `Sales` · `Inventory` · `Finance` · `More`, plus a persistent **AI Partner** button in the Home app bar and contextual "Ask / Advise" buttons on product, supplier and invoice screens.

**Merchandiser: own bottom nav** (role-based shell)
`Today` · `Visits` · `Outlets` · `Tasks` · `More`

**Salesperson:** `Home` (own KPIs) · `Sales` · `Customers` · `Products` (read) · `More`

All tabs mirror in RTL (the bottom-nav order reverses; back-arrow and chevron icons flip; charts keep time flowing in reading direction) [D-15].

---

## 3. Screen inventory (≈ 85 screens; ★ = MVP-1)

### A. Auth & onboarding
| ID | Screen | Notes |
|---|---|---|
| A1★ | Language picker + welcome | First launch; Arabic/English; persisted |
| A2★ | Sign in | Email + password |
| A3★ | Sign up | Terms + privacy consent captured |
| A4★ | Forgot / reset password | Deep-link return |
| A5★ | Verify email | Resend with cooldown |
| A6★ | Create business wizard | Name → business type → country/currency/timezone → language/numerals → tax mode → done |
| A7★ | Setup checklist | Add products, opening stock, accounts, invite team, first sale |
| A8★ | Demo mode | Load sample business; clearly bannered "DEMO DATA" |
| A9★ | Accept invitation / join business | |
| A10★ | Business switcher | Multi-business per user |
| A11 | Phone OTP sign-in | [D-14] |

### H. Home / Command Center
| H1★ | Command Center | Date range; KPI tiles; sales trend; revenue vs expenses; top products; alerts; quick actions |
| H2★ | Alerts center | Low stock, overdue AR/AP, margin anomaly, pending approvals |
| H3★ | KPI drill-down | Tile → underlying transactions (reconciliation view) |
| H4 | Dashboard customiser | Reorder/hide tiles by role |

### S. Sales & customers
| S1★ | Sales list | Status filters: draft, unpaid, partial, paid, voided |
| S2★ | Sale editor (draft) | Customer optional, lines, unit picker, line and invoice discount, tax, live margin (permission-gated) |
| S3★ | Invoice detail | Confirm/post, void, record payment, return, share PDF |
| S4★ | Record payment + allocation | Multi-invoice allocation, method, account |
| S5★ | Return editor | From original invoice; reason; restock yes/no |
| S6★ | Customers list | Balance, last order, tags |
| S7★ | Customer detail | History, payments, aging, notes, follow-ups |
| S8★ | Customer editor | Credit limit, custom price (optional) |
| S9 | Fast sale (POS-lite) | [D-3] |
| S10 | Follow-up reminders | |

### I. Inventory & purchasing
| I1★ | Products list | Search, category filter, stock badges (OK/low/out/over) |
| I2★ | Product detail | Stock, movements, avg cost, price, margin, markup, price history, reorder status, "Advise" |
| I3★ | Product editor | SKU/barcode, units & conversions, prices, min/max, reorder point, preferred supplier, expiry tracking flag |
| I4★ | Categories | |
| I5★ | Units & conversions | Explicit (1 case = 24 pcs) |
| I6★ | Stock movement ledger | Filter by type/product/date |
| I7★ | Stock adjustment | Reason required; approval if above threshold |
| I8★ | Stock count session | Blind count option; variance review → approve → posts `count_variance` |
| I9★ | Reorder list | Items at/below reorder point → "Create draft PO" |
| P1★ | Suppliers list | Balance, lead time |
| P2★ | Supplier detail | Products, price history, payments, balance, on-time rate |
| P3★ | Supplier editor | Terms, MOQ, lead time, contacts |
| P4★ | Purchase orders list | Lifecycle filters |
| P5★ | PO editor | Draft → submit → approve → ordered |
| P6★ | PO detail | Approve/reject; share PDF (manual send only) |
| P7★ | Goods receipt | Accept qty per line, partial receipts, landed cost (optional) |
| P8★ | Supplier bill & payment | Payables + allocation |
| P9 | Supplier comparison | MVP-2 |

### F. Finance
| F1★ | Finance overview | Cash by account, AR, AP, this-period P&L summary |
| F2★ | Accounts list | Cash, bank, wallet balances |
| F3★ | Account ledger | Transactions; reconcile flag |
| F4★ | Record expense | Category, account, attachment (receipt photo) |
| F5★ | Record other income | |
| F6★ | Transfer between accounts | |
| F7★ | Expense categories | Fixed/variable, direct/indirect, operating/capital |
| F8★ | Receivables aging | 0–30/31–60/61–90/90+ |
| F9★ | Payables aging | |
| F10★ | Management P&L | Net sales → COGS → GP → OpEx → Operating profit (est.), completeness badge |
| F11 | Cash-flow & due calendar | MVP-2 |
| F12 | Recurring items | MVP-2 |

### R. Reports
| R1★ | Reports hub | Grouped: Sales, Inventory, Purchasing, Finance, Customers, Merchandising |
| R2★ | Report viewer | Filters, drill-down, export CSV/PDF (permission-checked, row cap) |

### AI. Commercial Partner
| AI1★ | Purchase Advisor | Items to buy, qty range, urgency, supplier, cash impact, confidence, **Create draft PO** |
| AI2★ | Discount / price scenario calculator | Price, discount %, cost → margin, required uplift, break-even qty, price floor |
| AI3★ | Recommendation detail | Inputs, data range, assumptions, missing inputs, risks, confidence method; Approve/Reject |
| AI4 | AI chat | Arabic/English; summary + expandable reasoning; tool-backed numbers only |
| AI5 | Recommendations feed | Proactive cards (health insights, slow stock, cash risk) |
| AI6 | Promotion planner | Bundles, BOGO, tiers, clearance |
| AI7 | Scenario builder | Base / Conservative / Aggressive, editable assumptions |
| AI8★ | AI & data settings | Consent, opt-out, usage this month |

### M. Merchandising (★ only if [D-1] = distribution)
| M1 | Today (merchandiser home) | Planned visits, tasks due |
| M2 | Outlets list | Filter by territory |
| M3 | Outlet detail | Visit history, OOS trend, sales per outlet |
| M4 | Visit flow | Check-in (consented geo) → checklist → store audit → photos → issues → check-out |
| M5 | Store audit form | Per SKU: available, facings, price tag OK, promo OK, competitor note, shelf share |
| M6 | Tasks / issues list | Open → assigned → in progress → resolved |
| M7 | Task detail | Owner, due date, photos, comments |
| M8 | Visit plans (manager) | Weekly plan per merchandiser |
| M9 | Team & territories | Assign outlets |
| M10 | Merchandising KPIs | Planned vs done, coverage, compliance score, OOS rate, avg visit duration |
| M11 | Checklist template editor | |

### X. More / settings
| X1★ | More menu | |
| X2★ | Business profile | |
| X3★ | Team, roles & permissions | |
| X4★ | Invite member | |
| X5★ | Payment methods | |
| X6★ | Tax settings | None / inclusive / exclusive; rate(s) |
| X7★ | Document numbering | Prefixes per doc type |
| X8★ | Language, numerals, date & week start | |
| X9★ | Plan & usage | Pilot = read-only plan info |
| X10★ | Data export & backup | Full business export (CSV zip) |
| X11★ | Privacy & consents | Location, photos, AI, analytics |
| X12★ | My account | Profile, password, delete account (store requirement) |
| X13★ | Help & tutorial | |
| X14★ | Audit log | Owner/admin only |
| X15★ | Inventory & sales policies | Negative stock, valuation method (display), rounding, approval thresholds |

---

## 4. Key user flows (acceptance-level)

1. **Onboard:** A1 → A3 → A5 → A6 → A7 (or A8 demo). *Done when* the business exists, the owner role is assigned, and the checklist is visible.
2. **Credit sale:** S2 draft (no stock effect) → Confirm → posts the invoice number, `sale` stock movements (WAC cost snapshot) and the receivable → S4 partial payment → status `partially_paid` → final payment → `paid`. Revenue is recorded once at confirmation. Payments only move cash and AR.
3. **Return:** S3 → S5 select lines/qty ≤ sold − already returned → reason → restock? → posts the `sale_return` movement (if restocked, at the original cost snapshot), reduces net sales and AR, or creates a refund payment.
4. **Purchase:** I9 / AI1 → draft PO → approve (permission) → mark ordered (manual send; app never sends) → P7 receive (partial ok) → stock in + WAC update → supplier bill → payable → P8 pay.
5. **Stock count:** I8 start → count → variance review → approve (permission) → `count_variance` movements → valuation impact shown.
6. **Expense:** F4 → category, account, amount, receipt photo → cash out. It lands in OpEx in the P&L.
7. **Purchase Advisor:** AI1 → engine computes per-SKU demand, coverage and reorder qty (rounded to MOQ/pack) → shows confidence and missing inputs → user edits → **Create draft PO** → normal approval flow.
8. **Discount check:** AI2 → price, cost, discount % → required uplift / break-even qty / new margin / floor-price warning.
9. **Visit (if in scope):** M1 → M4 check-in → checklist → audit → photos → issue → check-out. Offline capture is not in the MVP-1 baseline [D-4].

---

## 5. Default role → permission matrix (editable per business)

| Permission group | Owner | Admin | Manager | Sales | Inventory | Finance | Merch |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Business settings, billing, delete business | ✅ | settings only | | | | | |
| Team & roles | ✅ | ✅ | | | | | |
| Create/confirm sales | ✅ | ✅ | ✅ | ✅ | | | |
| Void sale / approve return | ✅ | ✅ | ✅ | | | | |
| See cost & margin | ✅ | ✅ | ✅ | ⚙️ off | ✅ | ✅ | |
| Products & prices edit | ✅ | ✅ | ✅ | | price ⚙️ | | |
| Stock adjust / count approve | ✅ | ✅ | ✅ | | request only | | |
| POs create / approve | ✅ | ✅ | create+approve ≤ limit | | create | | |
| Receive goods | ✅ | ✅ | ✅ | | ✅ | | |
| Payments, expenses, accounts | ✅ | ✅ | ⚙️ | receive only | | ✅ | |
| Reports & exports | ✅ | ✅ | ✅ | own | inventory | finance | own visits |
| AI advisors | ✅ | ✅ | ✅ | | purchase | cash | merch |
| Approve AI recommendations | ✅ | ✅ | ⚙️ | | | | |
| Visits / audits / tasks | ✅ | ✅ | ✅ | | | | ✅ own |
| Audit log | ✅ | ✅ | | | | | |

⚙️ = configurable, default shown.
