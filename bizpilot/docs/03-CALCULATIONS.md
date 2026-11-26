# 03 — Calculation & Metric Specification (PROPOSED)

This is the contract for every number BizPilot shows. Each formula is implemented once in deterministic code (`bizpilot_calc` / SQL), covered by unit tests, and mirrored in `shared/test-vectors/`. **The LLM never computes these.**

Notation: `P` = list unit price excl. tax · `C` = unit cost (COGS, weighted average at time of sale) · `d` = discount fraction (0.10 = 10%) · `q` = quantity in base unit · `L` = supplier lead time (days) · `D` = average daily demand.

---

## 1. Rounding & precision

- Store and compute with `numeric(18,4)` / Dart `Decimal`. **No floating point.**
- Round **line totals** to the currency minor unit (EGP = 2 dp) **half away from zero**.
- Invoice-level discount is allocated to lines pro-rata to line value. The rounding residue goes to lines by largest remainder, so the sum of line amounts equals the invoice exactly.
- Invoice total = Σ rounded line net + Σ rounded line tax.
- Percentages are stored unrounded and displayed to 1 dp.
- Divisions by zero return `null` and the UI shows "—", never `0` or `∞`.

## 2. Price, margin, markup (never conflate)

| Metric | Formula | Example (P=100, C=70, d=10%) |
|---|---|---|
| Discounted (net) price | `p = P × (1 − d)` | 90.00 |
| Unit gross profit | `p − C` | 20.00 |
| Gross margin % | `(p − C) / p` | 22.2% |
| Markup % | `(p − C) / C` | 28.6% |
| Margin ↔ markup | `margin = markup / (1 + markup)` | — |
| Price for target margin m | `C / (1 − m)` | m=30% → 100.00 |
| Price for target markup u | `C × (1 + u)` | u=30% → 91.00 |
| **Price floor** (min-margin policy `m_min`) | `C / (1 − m_min)`; hard warning if `p ≤ C` | m_min=15% → 82.35 |

## 3. Discount & promotion economics

| Metric | Formula | Example |
|---|---|---|
| Volume multiplier to keep gross profit | `k = (P − C) / (P(1 − d) − C)`; **invalid if `P(1−d) ≤ C`** (no volume can recover it) | 30 / 20 = 1.5 |
| Required uplift | `k − 1` | **+50% units needed** |
| Promo contribution | `Q_promo × (P(1−d) − C − v) − F` (v = variable promo cost/unit, F = fixed campaign cost) | — |
| Break-even promo quantity | `Q* = (Q_base × (P − C) + F) / (P(1−d) − C − v)` | Q_base=100, F=200, v=0 → 160 units |
| Incremental contribution | `promo contribution − baseline contribution − cannibalisation (assumption)` | — |
| Promo ROI | `incremental contribution / (discount cost + F)` | — |
| Bundle | value `L = Σ P_i q_i`, cost `K = Σ C_i q_i`, GP `B − K`; component revenue `B × P_i q_i / L` (largest-remainder rounding) | — |
| Buy X get Y (same item) | revenue `P × X`, cost `C × (X + Y)`, effective discount `Y / (X + Y)` | Buy 2 get 1 → 33.3% |

Uplift from **actuals** = (promo-period units − baseline) / baseline. Baseline = average of the same weekday over the prior 4 non-promo weeks, or control outlets when merchandising data exists. Always labelled **"estimated"** unless a control group was used.

Elasticity is **never invented**. With fewer than 2 historical price/discount events for the SKU, the advisor shows break-even and scenario tables only, with no predicted demand response.

## 4. Inventory

**Units:** all stock is stored in the product's **base unit**. Each transaction line stores `entered_unit`, `factor`, and `base_qty = entered_qty × factor`. Conversions are explicit per product (`1 case = 24 pcs`) and never assumed.

| Metric | Definition |
|---|---|
| On hand | Σ ledger `base_qty` for product/location |
| Reserved | Qty on confirmed-but-undelivered sales orders. **MVP = 0** (confirming an invoice = delivery) |
| Available | `on_hand − reserved` |
| Inbound | Σ `(ordered − received)` on POs with status `ordered` / `partially_received` |
| **Inventory position** | `available + inbound` (used for reorder) |
| Inventory value | `on_hand × current WAC` |

**Valuation: moving weighted average cost (WAC)** [D-8]
- Receipt of `q_r` at landed unit cost `c_r`: `WAC_new = (max(on_hand,0) × WAC + q_r × c_r) / (max(on_hand,0) + q_r)`. If on hand ≤ 0, `WAC_new = c_r`.
- Sales, damage and negative adjustments leave at current WAC (snapshot stored on the line).
- Restocked returns come back at the **original sale's cost snapshot** and re-average like a receipt.
- Landed cost (freight etc.) is allocated to receipt lines by value (default) or quantity [config].
- Labelled "management valuation (weighted average)". It is **not audited accounting**.

**Negative stock policy** [D-10]: default **block** confirmation if `available < qty`. The owner can enable "allow and flag", which shows a red ledger badge and a reconciliation alert.

## 5. Reorder engine (Purchase Advisor)

| Step | Formula / rule | Default |
|---|---|---|
| Demand window | Last `W` days of net units sold (sales − returns) | W = 56 days |
| Avg daily demand `D` | net units / **in-stock selling days** (days ending with on-hand ≤ 0 are excluded to avoid under-forecasting) | — |
| Demand variability `σ_d` | Std dev of daily net units over in-stock days | — |
| Safety stock `SS` | `z × σ_d × √L`; if < 28 days of history → `D × safety_days` | z = 1.65 (95%), safety_days = 3 |
| Reorder point | `ROP = D × L + SS` | — |
| Order-up-to level | `S = D × (L + R) + SS` | R (review period) = 7 days |
| Raw order qty | `max(0, S − inventory_position)` | — |
| Rounding | Round **up** to supplier pack multiple, then ≥ MOQ qty; flag if MOQ value is unmet | — |
| Caps | ≤ `D × (shelf_life_days − sell_buffer)`, ≤ max stock if set | sell_buffer = 7 |
| Days of cover | `available / D` | — |
| Urgency | Critical: cover < L · High: cover < L + R · Normal: otherwise | — |
| Cash constraint | If Σ order value > cash budget, rank by urgency then gross-profit contribution and mark lines "deferred" | Budget = user input or cash − dues in next L days |
| Range | Low/high qty using `D × (1 ∓ WAPE)` | — |

Seasonality, promotions and trend adjustments are **phase 2**. Until then they appear as listed assumptions ("no seasonality adjustment applied").

**Confidence** (computed, never generated by the LLM):
`score = 0.4 × coverage + 0.3 × completeness + 0.3 × (1 − min(WAPE,1))`
- coverage = min(history_days / 90, 1)
- completeness = share of {cost, lead time, MOQ/pack, supplier} present
- WAPE = backtest error on last 28 days

High ≥ 0.75 · Medium ≥ 0.5 · Low < 0.5. The formula and inputs are shown with every recommendation.

## 6. Sales & profit stack (management P&L)

| Line | Definition |
|---|---|
| Gross sales | Σ qty × list price, excl. tax, confirmed invoices dated in period |
| − Discounts | Line + allocated invoice discounts |
| − Returns | Net value of returns **dated in period** (original period not restated) |
| **= Net sales (revenue)** | Recognised at **confirmation date (accrual)** [D-5] |
| − COGS | Σ cost snapshots of sold qty − cost of restocked returns |
| **= Gross profit** | Net sales − COGS |
| Gross margin % | Gross profit / net sales |
| − Inventory losses | Damage, negative adjustments, count variances (at WAC) |
| − Operating expenses | Expenses in operating categories, by expense date |
| **= Operating profit (management estimate)** | Shown with completeness badge |
| ± Other income / expenses | Non-operating categories |
| **= Estimated net profit (pre-tax)** | Shown **only** if completeness rules pass (below) |
| EBITDA | **Not shown in MVP.** Depreciation, amortisation and interest are not captured |

**Payments never create revenue.** Revenue comes from invoice confirmation. Cash comes from payments. They are separate event types, so nothing is double counted.

**Tax modes** (per business): `none` · `exclusive` · `inclusive` (net = gross / (1 + rate), rounded per line). All KPIs exclude VAT. VAT collected/paid is shown for information only, not for filing.

**Completeness badges**
- *Cost completeness* = share of net sales value with cost > 0. Below 95% the badge reads "Gross profit uses partial cost data".
- *Expense completeness*: the period is marked "expenses complete" by the owner, **or** recorded / expected recurring items ≥ 80%.
- Estimated net profit is displayed only when both pass. Otherwise it reads "Operating profit (based on recorded expenses only)".

## 7. Receivables, payables, cash

| Metric | Definition |
|---|---|
| Invoice balance | Total − Σ allocations − credited returns |
| Status | unpaid (0 allocated) · partially_paid · paid · voided |
| Customer credit | Unallocated payments (overpayment) |
| Aging buckets | By due date: current, 1–30, 31–60, 61–90, 90+ days overdue |
| DSO | avg AR / net credit sales × days in period |
| DPO | avg AP / purchases × days in period |
| DIO | avg inventory value / COGS × days in period |
| Cash conversion cycle | DIO + DSO − DPO |
| Inventory turnover | COGS / avg inventory value |
| Account balance | Σ account_transactions (opening + in − out ± transfers) |

## 8. Customers & merchandising KPIs

| KPI | Definition |
|---|---|
| Average basket | Net sales / confirmed invoices |
| Repeat rate | Customers with ≥ 2 invoices / customers with ≥ 1 invoice (period) |
| Visit completion | Completed / planned visits |
| Coverage | Outlets visited ≥ 1 / assigned outlets |
| Compliance score | Σ weight of passed items / Σ weight of applicable items |
| OOS rate | Audit lines `available = false` / audited SKU lines |
| Avg visit duration | mean(check-out − check-in) |
| Execution uplift | **Hidden** unless a control group exists and n ≥ 10 outlets per arm |

## 9. SaaS metrics (BizPilot's own business, internal admin only)

Computed from **real subscription data**. The owner's Excel projections are stored separately as labelled, editable `saas_assumptions` and **never shown as actuals**.

MRR (annual ÷ 12) · ARR = MRR × 12 · Net revenue = MRR − store/payment fees · Logo churn = cancels / active at start · ARPU = MRR / paying accounts · Gross margin = (net revenue − cloud − AI − support) / net revenue · LTV = ARPU × GM% / monthly churn · CAC = S&M spend / new paying accounts · CAC payback = CAC / (ARPU × GM%).
