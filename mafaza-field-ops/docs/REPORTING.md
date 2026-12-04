# Reporting — official KPI definitions

The formulas are implemented once on the server (`backend/src/modules/reports/reports.service.ts`), so the dashboard, the reports and every export show the same numbers.

## 1. What counts as a "check"
A **check** is the *latest* accepted, KPI-eligible record for each **(verified visit, SKU)**. It is taken from both stock counts and OOS records. One shelf check counts once, even if it was re-counted.

| Category | Rule |
|---|---|
| **AVAILABLE** | Stock quantity > 0 (after approved corrections) |
| **ZERO_STOCK** | Stock quantity = 0, or OOS of type `ZERO_PHYSICAL_STOCK` |
| **NOT_FOR_SALE** | OOS of type `NOT_AVAILABLE_FOR_SALE` |
| **NOT_LISTED** | OOS of type `NOT_LISTED` — reported separately, **not** in the denominator |

These are **excluded** from KPIs:
* records that were rejected or are still under review;
* records invalidated by an approved correction;
* duplicates;
* records from a visit that was not verified.

## 2. Formulas
```
Total Valid Checks  = AVAILABLE + ZERO_STOCK + NOT_FOR_SALE
Availability Rate % = AVAILABLE / Total Valid Checks × 100
OOS Rate %          = (ZERO_STOCK + NOT_FOR_SALE) / Total Valid Checks × 100
Visit Completion %  = Completed visits / Planned visits × 100
Login Compliance %  = Days worked / Scheduled working days × 100
On-time Rate %      = Days started on time / Scheduled working days × 100
```
A rate whose denominator is 0 is shown as "—", not 0 %.

## 3. Reports
| Report | Content | Formats |
|---|---|---|
| Dashboard (`/dashboard`) | Today in Cairo time: coordinators, sessions, visits, completion %, stock/OOS counts (accepted only, as in reports; records under review are shown in their own card), 7-day trend, top OOS SKUs, recent alerts | screen |
| Daily (`/reports/daily`) | Per coordinator per day: planned / completed / missed visits, completion %, stock and OOS records | Excel, CSV, PDF |
| Coordinators (`/reports/coordinators`) | Scheduled days, days worked, on-time days, login compliance %, visit completion %, late visits, availability / OOS % | Excel, CSV, PDF |
| Branches (`/reports/branches`) | Per branch: checks by category, availability %, OOS %, not listed | Excel, CSV, PDF |
| Products (`/reports/products`) | Per SKU: checks by category, availability %, OOS % | Excel, CSV, PDF |

Filters: date range, area, coordinator, supervisor, branch, category, product, SKU. Supervisors get only their own scope; this is enforced on the server.

## 4. Time zone
Days are Cairo calendar days (`Africa/Cairo`). Storage is UTC. A record captured at 23:50 Cairo time belongs to that Cairo day, whatever the UTC date.
