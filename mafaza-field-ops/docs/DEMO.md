# Final demonstration script (≈ 30 min)

Setup: portal on a laptop/projector (Arabic), one Android phone and one iPhone with the app, demo data seeded (development seed), a phone that can toggle airplane mode.

| # | Minute | Show | Proves |
|---|---|---|---|
| 1 | 0–3 | Portal login as `manager` → dashboard (KPIs, trend, top OOS) → switch to English and back | Management view, AR/EN, RTL |
| 2 | 3–6 | Phone: login as `coord1` **outside** the area → refused; inside → accepted | Acceptance #1, #2 |
| 3 | 6–8 | Second phone, same user → "device pending approval" + ID → portal **Devices** → approve | #3, device control, audit |
| 4 | 8–10 | Start work session → portal **Live map** shows the coordinator | Tracking during session, #16 |
| 5 | 10–15 | Start visit (show distance to branch) → stock 12 → negative quantity blocked → OOS without photo blocked → OOS with photo accepted | #6, #7, #8, #9, geofence |
| 6 | 15–19 | **Airplane mode** → 2 stock + 1 OOS with photo → "saved offline", pending = 3 → airplane off → synced → portal shows records flagged *offline* with the photo | #10, #11, #12, #13 |
| 7 | 19–21 | Android: enable a mock-location app (Developer options) → record stock → app shows "Under review" → portal **Reviews** → approve with a reason | Risk engine, review flow |
| 8 | 21–23 | Portal **Stock** → try to change an accepted record → only a *correction* with reason is possible; original kept | #18, immutability |
| 9 | 23–25 | End session on the phone → live map shows the session ended; no new points | #15 |
| 10 | 25–27 | **Reports** → Branches → export Excel + PDF; formulas in REPORTING.md | Official KPIs, exports |
| 11 | 27–30 | **Audit** log: device approval, live-map view, export, correction — each with actor, time, reason | #17 |

Backup slide: the automated test run (`npm run test:e2e` → 51 passed, `flutter test` → 24 passed), and [LIMITATIONS](LIMITATIONS.md).
