# ASSUMPTIONS

These defaults are used until the owner confirms or replaces them. Each one is tagged with the decision it depends on (see `DECISIONS.md`).
**None of these are facts.** Spreadsheet projections are planning inputs only and are never shown as production truth.

## Market & product
| ID | Assumption | Depends on | How we validate |
|---|---|---|---|
| A-1 | First market is Egypt; EGP is the default currency, not a hard-coded one | D-1, D-7 | Pilot cohort |
| A-2 | Beachhead = wholesale/distribution + small FMCG brands | D-1 | 15 owner interviews + pilot usage |
| A-3 | Typical pilot business: 1 location, 2–15 users, ≤ 2,000 SKUs, ≤ 300 invoices/day | D-1 | Pilot data; load test at 10× |
| A-4 | Owners will record purchase costs; without cost, margin features degrade gracefully | — | Cost-completeness metric in pilot |
| A-5 | Plans Free / Pro EGP 199/mo / Business EGP 499/mo are **price hypotheses** | D-20 | WTP research in pilot |
| A-6 | FX for unit economics ≈ EGP 50 per USD (**unverified**) | D-9 | Check rate at M5/M6 |

## Operations & data
| ID | Assumption | Depends on |
|---|---|---|
| A-7 | Confirming a sales invoice = goods delivered (no separate delivery note in MVP), so reserved stock = 0 | — |
| A-8 | One stock location per business in MVP; schema supports more | — |
| A-9 | Prices are entered tax-exclusive by default; tax mode is per business (none/exclusive/inclusive) | D-6 |
| A-10 | Egypt standard VAT shown as a configurable rate, not hard-coded | D-6 |
| A-11 | Revenue recognised at invoice confirmation (accrual); returns booked in the return's period | D-5 |
| A-12 | Moving weighted-average cost; landed cost allocated by value | D-8 |
| A-13 | Negative stock is blocked unless the owner enables it | D-10 |
| A-14 | Invoice numbers are gapless per doc type, assigned on confirmation | D-16 |
| A-15 | Week starts Saturday; fiscal year Jan–Dec; timezone Africa/Cairo default | D-19 |
| A-16 | Purchase Advisor defaults: 56-day demand window, 7-day review period, 95% service level, 3 safety days when history is short | — |
| A-17 | Minimum-margin policy default 15% (price-floor warning), editable | — |

## Technical
| ID | Assumption | Depends on |
|---|---|---|
| A-18 | Online-first; users usually have mobile data; failed posts retry with idempotency keys | D-4 |
| A-19 | Supabase hosted in a region chosen with counsel (default Frankfurt) | D-13 |
| A-20 | Email/password auth in MVP-1 | D-14 |
| A-21 | Small exports (≤ 5,000 rows) are generated on device; larger ones run as server jobs | — |
| A-22 | Photos compressed on device to ≤ 1600 px / ~300 KB; retention 12 months default | — |
| A-23 | Location captured only at visit check-in/out with explicit consent; no background tracking | — |
| A-24 | AI features are off until the business owner consents; customer PII is not sent to the LLM unless required for the question | D-9 |
| A-25 | Store fees modelled at 15% (small-business / subscription rate); **verify current Apple/Google terms before M6** | D-11 |
| A-26 | Supported OS: Android 8.0+ (API 26), iOS 15+ (**to confirm against current Flutter minimums at M1**) | — |
