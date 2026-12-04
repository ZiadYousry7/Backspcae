# UI / UX guide

## 1. Principles
1. **Arabic first.** Arabic and RTL are the default on the phone and in the portal. English is one tap away. Every label is translated; nothing is hard-coded in one language.
2. **Always show what is not yet on the server.** The phone's sync bar is visible on every screen: online/offline, pending count, *Sync now*.
3. **One clear result per action:** Accepted (green), Under review (orange), Saved offline (indigo), Rejected + reason (red).
4. **The server decides.** The phone checks the obvious (negative quantity, decimals for whole units, missing photo) for speed. Final validation is always on the server.
5. **No dead buttons.** Every visible button does something real. Actions a role can't use are hidden *and* refused by the server.

## 2. Mobile screens
| Screen | Content |
|---|---|
| Sign in | Username, password, language switch, privacy note; device ID shown if approval is pending |
| Change password | Forced for temporary passwords; rules shown before submit |
| Today | Name and date, work session card (expiry, offline window, tracking status), KPIs (planned, completed, stock, OOS, under review), today's visits in order with status |
| Visit | Branch, address, *Check my location* (distance vs geofence, accuracy, mock warning), Start / Complete / Branch closed, product list (branch assortment only) with search by name, code or barcode |
| Record sheet | Stock tab (quantity + unit) / OOS tab (reason, type, camera photo, notes) |
| My records | On-phone items not yet final (pending, review, rejected + reason), then the last 7 days from the server |
| Settings | Language, sync, change password, device ID, version, privacy, sign out (warns if records are unsynced) |

Touch targets are ≥ 48 dp. The sync bar and statuses use both colour and text, never colour alone.

## 3. Portal
* Sidebar by permission; top bar with language switch and notifications.
* Tables: search, filters, paging, Excel/CSV/PDF export where relevant.
* Sensitive actions (disable user, revoke device, approve/reject, correct, change settings) always ask for a **reason**, which goes to the audit log.
* Maps: areas as polygons, branches as pins with the geofence circle, live coordinators coloured by freshness.

## 4. Status colours
| Colour | Statuses |
|---|---|
| Green | ACCEPTED, COMPLETED, ACTIVE, AUTHORIZED, LIVE |
| Blue | IN_PROGRESS, ACKNOWLEDGED |
| Amber / orange | PENDING, REQUIRES_REVIEW, WARNING, STALE, HIGH |
| Red | REJECTED, MISSED, REVOKED, SUSPICIOUS, RESTRICTED, CRITICAL |
| Grey | PLANNED, NOT_CHECKED |

## 5. Numbers, dates and RTL
* Times are shown in Cairo local time (24 h). Numbers, codes and time ranges are wrapped in a left-to-right isolate, so "09:00–10:00" never flips inside Arabic text.
* Names come from paired fields (`nameAr` / `nameEn`), falling back to the other language when one is empty.
