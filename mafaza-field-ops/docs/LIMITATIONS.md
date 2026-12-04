# Known limitations and risks — V1

Read this before go-live. Each item says what can happen and what to do about it.

## 1. Field reality
| Limitation | What happens | Mitigation |
|---|---|---|
| **GPS tracking is not continuous** | Android battery savers (Xiaomi, Huawei, Samsung…), force-stop, revoked permissions, no fix indoors, and iOS suspending the app all cause gaps | Gaps show as *stale* on the live map, never hidden. Brief coordinators on battery settings. "Stale device" alert rule. |
| GPS accuracy indoors is often 20–100 m | Visits near the geofence edge may be refused or flagged | Geofence allowance (`geo.branch_accuracy_allowance_max_m`); correct branch pins; review queue |
| GPS spoofing can't be prevented completely | A determined user with special hardware or a modified app can fake location | Multi-signal risk engine, supervisor review, spot checks; enable Play Integrity / App Attest (below) |
| Offline window is 4 h | After 4 h without internet, new records are blocked until the phone reconnects | By design (setting `session.offline_validity_hours`) |
| Phone lost before sync | Unsynced records on that phone are lost if the phone is never recovered | Sync is automatic and frequent; the pending counter is always visible |

## 2. Not included in V1 (by decision)
* ERP integration (excluded by the master prompt).
* Play Integrity (Android) / App Attest (iOS) attestation: the integration points and settings exist, but they are not configured. Integrity verdicts are recorded as UNVERIFIED.
* MFA for web users; push notifications need Firebase credentials (in-app notifications work without them).
* External penetration test (recommended before go-live).

## 3. Verification status at hand-over
| Item | Status |
|---|---|
| Backend: 45 unit + 51 API end-to-end tests, including all 18 acceptance scenarios | Pass |
| Web portal: production build; browser-tested in Arabic and English for admin and supervisor roles | Pass |
| Mobile: static analysis (0 issues) + 28 tests, including full UI flows against a fake API and the Cairo time-zone rule | Pass |
| Mobile on **real Android and iOS devices** | **Not yet done.** The build environment had no Android SDK / Xcode. CI builds the APK and iOS app; run the manual checklist in [TEST-CASES §5](TEST-CASES.md) on at least 2 Android brands and 1 iPhone before rollout. |
| Docker production stack (Caddy HTTPS, API, portal, PostGIS, Redis) | Pass: migrations auto-applied; only the admin is seeded; the admin is blocked until the temporary password is changed; httpOnly + Secure cookies; cross-site requests refused; Swagger off; database and Redis not exposed; backup → restore drill exact (DB + photos) |
| Map tiles | The portal uses OpenStreetMap tiles. For heavy production use, switch to a commercial tile provider (OSM's usage policy). |

## 4. Operational dependencies
* `DATA_ENCRYPTION_KEY` and `BACKUP_PASSPHRASE` must be kept safe. If they are lost, photos and backups can't be read.
* Backups must be copied off the server and restore-tested monthly.
* The phone app shows all times in Cairo time using Egypt's current summer-time rule (last Friday of April to last Thursday of October). If Egypt changes the rule, update `mobile/lib/core/cairo_time.dart` and release a new app version. The portal and server use the system time-zone database.
* MinIO no longer publishes public Docker images. Photo storage therefore defaults to an encrypted local volume, or any managed S3 bucket.
