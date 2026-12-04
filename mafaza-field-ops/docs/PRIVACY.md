# Privacy — location and personal data

This summarizes how the system handles coordinators' data. HR and Legal should approve it, together with the employee notice, before go-live. It is not legal advice.

## 1. What is collected, and when
| Data | When | Why |
|---|---|---|
| GPS position, accuracy, speed, heading | At sign-in, at each field action, and every 1–2 min **only during an active work session** | Verify the work was done at the branch; supervisors' live view |
| Device model, OS, app version, device ID, root/emulator/mock indicators | Sign-in and field actions | Device authorization and fraud prevention |
| Shelf photos | Out-of-stock records only (camera, no gallery) | Evidence of the shelf situation |
| Name, employee ID, phone, email, username | Created by the admin | Account management |
| IP address, login times, actions | Every request | Security and audit |

**Not collected:**
* location outside a work session — tracking stops on session end, logout, expiry or device revocation;
* contacts, other photos, microphone;
* browsing or app usage.

The phone shows a permanent notification (Android) or the blue location indicator (iOS) while tracking runs.

## 2. Who can see it
| Role | Access |
|---|---|
| Coordinator | Own records and history only |
| Supervisor | Own team and areas: live positions, visits, records |
| Management | All coordinators; location history |
| Admin | Configuration; does not need routine access to locations |

Every view of live locations and location history is written to the audit log.

## 3. Protection
* Encrypted in transit (TLS).
* Encrypted at rest: the phone database, photos on the server, backups.
* Access limited by role and scope. See [SECURITY](SECURITY.md).

## 4. Retention (configurable in Settings)
| Data | Default | Then |
|---|---|---|
| Location points | 180 days | deleted by the nightly job |
| OOS photos | 365 days | file deleted; the OOS record stays, with the photo marked PURGED |
| Audit log | 5 years | deleted |
| Transactions (stock/OOS/visits) | kept | business records |

Phone: synced items are cleared from the phone after 30 days. Photos are cleared as soon as the server confirms they were uploaded.

## 5. Employee rights and notice
* Give each coordinator a written notice of this processing before installation.
* Requests to access or correct personal data go to HR, which exports them through the portal.
* Ending employment: disable the user. Data is kept per the retention above, then deleted.
