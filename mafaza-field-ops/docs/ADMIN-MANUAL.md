# Portal manual — Supervisors, Management, Administrators

Portal: `https://portal.<domain>`. Arabic by default; switch language from the top bar. Coordinators cannot sign in to the portal.

## 1. Who can do what (default roles)
| Capability | Supervisor | Management | Admin |
|---|:-:|:-:|:-:|
| Dashboard, live map, sessions, visits, stock, OOS, inventory, alerts, reports + export | own team/areas | all | all |
| Review queue (approve / reject records under review) | ✓ | ✓ | ✓ |
| Location history | — | ✓ | ✓ |
| Visit plans, extra visits, visit-exception approvals | — | ✓ | ✓ |
| Schedules | view | manage | manage |
| Stock corrections | — | ✓ | ✓ |
| Audit log | — | ✓ | ✓ |
| Users, areas, branches, products, devices, roles, settings | view (users/areas/branches/products) | view | manage |

Roles and permissions can be changed in **Roles**. The server enforces them; hiding a menu is not what protects the data.

## 2. First-time set-up (Admin), in this order
1. **Account →** change the seeded admin password.
2. **Areas →** draw each area on the map (polygon). Every edit is versioned.
3. **Branches →** download the Excel template, fill it, upload it with *Validate only* first, then *Import*. Check each branch's pin and geofence radius (default 150 m). Set the **assortment** (the SKUs each branch must check).
4. **Products →** Excel import (categories, products, SKUs, units, barcodes).
5. **Users →** create supervisors and coordinators. Assign each coordinator an area and a supervisor. The system shows a **one-time temporary password**; give it to the person directly. They must change it at first login.
6. **Devices →** each coordinator signs in once from their phone. The phone shows its device ID, and the device appears here as *Pending*. Approve it. One active device per coordinator; approving a new one revokes the old one.
7. **Schedules →** working days and hours per coordinator (breaks, temporary overrides, holidays, days off, custom hours).
8. **Visits →** build the visit plan per day (branch, time window, order), or copy a previous day or week.
9. **Settings →** review the policy values (offline window 4 h, tracking 90 s, GPS accuracy 100 m, grace periods, alert rules, retention). Every change is audited.

## 3. Daily supervision
| Task | Where | Notes |
|---|---|---|
| Who is working now | **Live map**, **Sessions** | Positions older than 5 min show as *stale* (phone offline, GPS off, battery saver). Every live-map view is audited. |
| Visit progress | **Visits** | Planned / in progress / completed / missed (auto-marked 60 min after the window) |
| Records needing a decision | **Reviews** | Suspicious records (mock GPS, broken offline chain, clock skew, a stock count and a "zero physical stock" report for the same product in the same visit…). Approve → counted in KPIs; reject → excluded. A reason is required. |
| Stock / OOS evidence | **Stock**, **OOS**, **Inventory** | OOS photos open from the record. Flag a record for investigation or add a comment. |
| Wrong quantity | **Stock → record → Correct** (Management) | Creates a correction with a reason. The original is never changed. |
| Branch closed / can't visit | **Visits → exception** | Approve or reject coordinator exceptions |
| Alerts | **Alerts** | Acknowledge → resolve. Rules: missed visit, stale device, suspicious login, outside area… |
| Lost / changed phone | **Devices → Revoke** | Signs the user out everywhere, ends the session, and stops offline sync from that phone. Then approve the new device. |
| Forgotten password | **Users → Reset password** | New temporary password, shown once |
| Leaver | **Users → Disable** | Login refused immediately; history kept |

## 4. Reports
**Reports** → choose the report (Daily, Coordinators, Branches, Products) and filters → export to Excel, CSV or PDF. The formulas are in [REPORTING](REPORTING.md). Exports are audited.

## 5. Audit
**Audit** (Management/Admin): filter by user, action, entity, date. It covers logins, failures, device decisions, user/role/area/schedule changes, approvals, corrections, settings changes, exports and live-location views.

## 6. Good practice
* Review the **Reviews** queue daily; records under review are excluded from KPIs until a decision.
* Don't approve a device you didn't expect: call the coordinator first.
* Keep each coordinator's area polygon and branch pins accurate. Most "outside area" rejections are bad pins, not bad coordinators.
