# Security

> **No system is unhackable, and this one makes no such claim.** The goal is defence in depth: every control assumes the one before it can fail, and every important action leaves evidence.

## 1. Controls in place
| Area | Control |
|---|---|
| Transport | HTTPS only (Caddy, automatic certificates, HSTS). Release mobile builds refuse `http://`. Android `usesCleartextTraffic=false`; iOS ATS on. |
| Passwords | argon2id hashes. Policy: ≥ 10 characters with upper, lower, digit and symbol, and must not contain the username (enforced on the server). Temporary passwords must be changed at first login: until then the API refuses every request except profile, change-password and logout (`PASSWORD_CHANGE_REQUIRED`), so skipping the screen does not help. Lockout after 5 failures for 15 min. Login errors don't reveal whether a username exists. |
| Tokens | 15-min JWT access tokens plus rotating refresh tokens (stored hashed). Reusing a refresh token revokes the whole token family. Web tokens live only in `httpOnly; Secure; SameSite=Strict` cookies; browser JavaScript never sees them. Mobile tokens are kept in the Keychain/Keystore (`first_unlock_this_device`, not backed up). |
| Authorization | Server-side RBAC (permissions per role) plus data scope (supervisor: own areas and team; coordinator: own data). Coordinators can't use the portal; web users can't use mobile endpoints. Role changes need `roles.manage`; nobody can grant a permission they don't have. |
| Devices | One authorized device per coordinator. A new device needs supervisor/admin approval, and its id is shown in the app. Revoked devices are refused immediately. |
| Location integrity | Fresh GPS fix per action (never last-known). Server checks: geofence, accuracy, area polygon, impossible speed, repeated identical coordinates, clock skew, mock-location flag, root/emulator flags. A single indicator → WARNING or REQUIRES_REVIEW; corroborated indicators → RESTRICTED (blocked). The client's GPS is never trusted alone. |
| Offline integrity | Per-session HMAC key, SHA-256 hash chain, sequence numbers, a 4-hour validity window, and server-side replay and gap detection. Tampered chains are quarantined with evidence. |
| Data at rest | Phone: SQLCipher DB (random 256-bit key in Keychain/Keystore), no cloud backup. Server: photos AES-256-GCM encrypted on disk (or S3 server-side encryption); per-session signing keys encrypted with `DATA_ENCRYPTION_KEY`; encrypted backups (AES-256, PBKDF2). |
| Uploads | Images only, checked by content (magic bytes), not by extension. SVG/HTML/executables rejected. Size limit (10 MB). SHA-256 checksum must match. Optional ClamAV scanning. Photos are served only through authorized API calls, never public URLs. |
| Records | Accepted transactions can't be edited or deleted (database triggers). Corrections are separate, reasoned and audited. |
| Audit | Logins, failed logins, device decisions, user/role/area/schedule changes, approvals, corrections, settings, exports and live-location views. Each entry records actor, IP, device, before/after state and reason. |
| API hardening | Strict DTO validation (unknown fields rejected → no mass-assignment), parameterized SQL, rate limits (login 10/min/IP, global 300/min), Helmet headers, generic error bodies (no stack traces), CORS allow-list. |
| Web | Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, strict Referrer-Policy, same-origin checks on all mutations (CSRF). |
| Secrets | Never in source control (`.env` is git-ignored). Production refuses to start without strong secrets. `scripts/gen-secrets.sh` generates them. Postgres TLS verifies certificates by default. |
| Containers | Non-root runtime images. Only ports 80/443 published. DB/Redis/API on a private network. Redis password-protected. |

## 2. Security tests (automated, `backend/test/security.e2e-spec.ts`)
Unauthorized access, forged / `alg=none` tokens, refresh-token reuse, lockout, username enumeration, portal/mobile separation, privilege escalation, team scope, spoofing indicators (block vs review), revoked device, disguised executables, SVG/HTML upload, checksum mismatch, oversized file, mass-assignment, injection, error leakage and security headers. Offline tampering and replay are covered in `acceptance.e2e-spec.ts` (#14). See [TEST-CASES](TEST-CASES.md).

## 3. Not covered in V1 (accepted risks)
| Gap | Impact | Mitigation / next step |
|---|---|---|
| Play Integrity / App Attest not configured | A modified app or a rooted phone can hide root and mock indicators | Configure the env keys in `backend/.env.example` (integration points exist); until then, verdicts are UNVERIFIED |
| GPS spoofing by a determined user | Hardware spoofers or a modified app can fake locations | Corroboration rules, speed and pattern checks, supervisor review, unannounced spot checks |
| Lost or stolen unlocked phone | Up to 4 h of offline work in the attacker's hands | Revoke the device in the portal (blocks sync and login), short offline window, OS screen lock required by company policy |
| Penetration test | Not performed | Run an external pentest before go-live |
| MFA for web admins | Not implemented | Recommended for administrators in V2 (or put the portal behind SSO/VPN) |
| WAF / DDoS protection | Not included | Put Caddy behind Cloudflare or a similar service |

## 4. Reporting a vulnerability
Send it privately to the IT owner of the deployment, not to a public issue tracker. Rotate any exposed secret immediately (`scripts/gen-secrets.sh`). Rotating `JWT_ACCESS_SECRET` signs everyone out.
