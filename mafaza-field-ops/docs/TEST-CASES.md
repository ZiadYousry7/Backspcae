# Test cases

## 1. Acceptance scenarios (master prompt §Acceptance)
All 18 are automated. API: `backend/test/acceptance.e2e-spec.ts` runs a real server against a real PostGIS database. App: `mobile/test/*`.

| # | Scenario | Automated by | Expected result |
|---|---|---|---|
| 1 | Coordinator logs in inside assigned area | API #1 · App "full field day" | 200, tokens, risk NORMAL |
| 2 | Cannot log in outside assigned area | API #2 | 403 `OUTSIDE_ASSIGNED_AREA`, login history + security event |
| 3 | Unauthorized device rejected | API #3 · App "device pending approval" | 403 `DEVICE_PENDING_APPROVAL`, approval request created, device id shown |
| 4 | No access to another area's branches | API #4 · admin "supervisor cannot read a branch outside their areas" | 403 |
| 5 | Cannot submit an unscheduled visit | API #5 | 404 `VISIT_NOT_FOUND`; stock without a started visit refused |
| 6 | Valid stock auto-accepted | API #6 · App "full field day" | ACCEPTED |
| 7 | OOS without photo rejected | API #7 · App (submit disabled until photo) | rejected `PHOTO_REQUIRED` |
| 8 | Valid OOS (with photo) accepted | API #8 · App (photo uploaded before the record) | ACCEPTED |
| 9 | Negative quantity rejected | API #9 · App (blocked on the phone) | rejected `NEGATIVE_QUANTITY` |
| 10 | Offline stock stored securely | API #10 · App sync tests + "full field day" | signed, hash-chained, encrypted, flagged offline |
| 11 | Offline OOS keeps its photo | API #11 · App "photo-first sync" | photo uploaded first, record linked by `clientAttachmentId` |
| 12 | Reconnection syncs | API #12 · App "full field day" (offline → sync now) | outbox empty, per-event status returned |
| 13 | No duplicates | API #13a/#13b · App "duplicate/rejected are final" | second send → DUPLICATE, one row |
| 14 | Invalid offline events quarantined | API #14 (tampered hash, bad signature, replay, gap) | REQUIRES_REVIEW / REJECTED with evidence |
| 15 | Tracking stops after session end | API #15 · App "full field day" | points after end refused; app tracking stopped |
| 16 | Management sees authorized live locations | API #16 | scoped to the viewer; view audited |
| 17 | Sensitive actions audited | API #17 · admin "disable → enable audited" | audit rows with actor, before/after, reason |
| 18 | Coordinators can't edit accepted transactions | API #18 | 403; DB trigger blocks UPDATE/DELETE |

## 2. Security tests (`backend/test/security.e2e-spec.ts`, 20 tests)
| Requirement | Tests |
|---|---|
| Unauthorized API access | no token → 401; coordinator ↔ portal separation |
| Invalid tokens | forged signature, malformed, `alg=none` → 401 |
| Replayed transactions | refresh-token reuse revokes the family; offline replay (#14); duplicate ids (#13) |
| GPS spoofing indicators | corroborated indicators → RESTRICTED (login blocked, recorded); single mock flag → REQUIRES_REVIEW |
| Device changes | revoked device refused; new device → pending approval (#3) |
| Offline event tampering | hash / signature / sequence checks (#14) |
| Role escalation | supervisor can't manage roles; management can't assign roles; team scope |
| Malicious uploads | executable disguised as JPEG, SVG/HTML, checksum mismatch, oversized file |
| Other | lockout, username enumeration, mass-assignment, injection as data, no stack traces, security headers |

## 3. Administration tests (`backend/test/admin.e2e-spec.ts`, 7 tests)
User creation with a one-time temporary password, area reassignment history, password policy, disable/enable with audit, supervisor branch scope, schedule dates, calendar windows, temporary password blocked by the API until changed.

## 4. Mobile tests (`mobile/test`, 28 tests)
* `integrity_test.dart`: canonical JSON, hashes and HMAC match the server's vectors byte for byte (Arabic text, control characters, numbers).
* `sync_test.dart`: online accept, rejection not queued, offline chain, 5xx queued, expired authorization, photo-first sync, RETRY ordering, final statuses, queue-behind-pending, network failure, GPS point upload.
* `app_flow_test.dart` (real screens against a fake API):
  * Arabic RTL default and English switch;
  * device approval;
  * forced password change;
  * full field day;
  * logout keeps unsynced records, and another user is blocked;
  * expired offline authorization.
* `cairo_time_test.dart`: times always shown in Cairo time whatever the phone's time zone (winter UTC+2, summer UTC+3, both change-over nights).

## 5. Manual device checklist (before each release, Android **and** iOS)
| # | Check | Pass when |
|---|---|---|
| M1 | Install, first launch in Arabic, switch to English | Layout mirrors correctly, no clipped text |
| M2 | Location permission "Allow all the time"; start session; lock the phone 15 min | Points every 1–2 min in the portal's live map/history (gaps possible on aggressive battery savers — note the model) |
| M3 | Airplane mode: start visit, 3 stock, 1 OOS with photo, complete visit | All saved "offline"; pending counter correct |
| M4 | Kill the app, reopen while still offline | Pending items still there |
| M5 | Reconnect | Everything syncs; portal shows the records flagged "offline" with the photo |
| M6 | Mock-location app enabled | Records go to review / login blocked per policy |
| M7 | End session | Notification disappears (Android) / blue indicator gone (iOS); no more points |
| M8 | Wait > 4 h offline (or set the setting to 1 h) | New records blocked with the expiry message |
| M9 | Revoke device in portal | App is signed out at next request |

## 6. How to run
```bash
cd backend && npm run test:unit && npm run test:e2e    # needs PostGIS on localhost:5432 (postgres/postgres)
cd web && npm run build
cd mobile && flutter analyze && flutter test
```
