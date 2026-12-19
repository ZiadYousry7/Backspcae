# Offline Sync Design (Decision 1)

## 1. Principles
1. **Local-first**: UI reads/writes the local DB only. Network is a background concern.
2. **Server is source of truth** after a successful push; it re-validates everything (RLS + triggers).
3. **Never silently overwrite** conflicting data. Conflicts are surfaced to the user.
4. **Always visible status**: Online · Offline · Syncing · Synced · Sync failed · N pending.

## 2. Shared contract (`packages/core/src/sync`)
```ts
SyncOperation { op_id, entity, entity_id, type: insert|update|delete,
                patch, base /* original values of patched fields */, base_version,
                user_id, local_ts, status: pending|inflight|applied|conflict|rejected, attempts, next_attempt_at }
LocalStore  { getRow, putRows, applyLocalWrite(op+row, atomic), listPending, markOp, getCursor, setCursor, ... }
Transport   { push(ops[]) → results[], pull(cursor, limit) → {rows, cursor, has_more} }
```
Implementations: **Dexie/IndexedDB** (web), **expo-sqlite** (mobile), in-memory (tests).

## 3. Write path
```
user edit → LocalStore.applyLocalWrite(row', op)   // one local transaction
          → engine.schedule()                       // immediate if online
```
* Multiple pending updates to the same row are **coalesced** (patches merged, earliest `base` kept).
* Insert followed by updates before sync → single insert with merged patch.
* Insert then delete before sync → both dropped (never reaches server).

## 4. Push (server `sync_push`)
| Case | Server action | Client action |
|---|---|---|
| op_id already processed | return stored result (`replayed`) | mark applied |
| insert | insert with defaults, server stamps owner/version/seq | replace local row with server row |
| update, base matches current for all patched fields | apply | replace local row |
| update, a patched field changed on server since base **and** differs from patch | **conflict** row in `sync_conflicts` | show conflict UI (keep mine / keep server / edit) |
| update on `strict` entity (NPD formulas, costing, approvals, forecasts) with stale `base_version` | **conflict** for every differing field | same |
| `lww` entity (habit log, mood of the day) | apply | replace |
| validation / permission / gate failure | `rejected` + SQLSTATE + message, **not recorded** | restore server row, show reason |

Batch ≤ 200 ops, each in its own sub-transaction (one failure does not block the batch).
Ordering is FIFO so parents sync before children.

## 5. Pull (server `sync_pull`)
* Returns rows with `server_seq > cursor` across all registered entities, **RLS filtered**.
* Applied only if `row.version >= local.version` and the row has no pending local op (pending ops are rebased on top).
* **Commit-safety window**: the cursor only advances past rows older than 30 s. Postgres transactions on Supabase
  are bounded by `statement_timeout` (8 s), so no in-flight lower sequence can appear behind the cursor. Recent rows are
  re-delivered once and applied idempotently.
* Access revocation: `sync_visible_ids(entity)` lets the client drop rows it can no longer see (run on login + daily).

## 6. Retry & scheduling
* Exponential backoff with jitter: 1 s, 2 s, 4 s … capped at 5 min; `attempts` persisted.
* Triggers: app start, connectivity regained (`online` event / NetInfo), app foreground, after each local write (debounced 1 s), 60 s timer while active.
* Background: web Background Sync where supported; mobile `expo-background-fetch` best-effort. **Not guaranteed by iOS/Android/browsers** — the app always syncs immediately when active.
* Restart recovery: `inflight` ops are reset to `pending` at startup; op_id idempotency prevents duplicates.

## 7. NPD special protection
* Approved formulas/costings are locked in the DB — an offline edit to a locked record is **rejected**, never merged.
* Offline approval decision = local row with status **Pending synchronization**; the server validates authorization,
  self-approval and request state, then records it. UI never shows "Approved" until the server confirms.
* Stage moves are re-checked against gates at push time.

## 8. Security of cached data
* Web: IndexedDB is origin-scoped; DB is per-user (`lp_<userId>`) and deleted on logout. No tokens in localStorage (HTTP-only cookies).
* Mobile: SQLite in app sandbox; auth tokens in Keychain/Keystore (`expo-secure-store`); DB wiped on logout.

## 9. Observability
`sync_log` (local): each run's pushed/pulled/conflict/rejected counts and errors, visible in Settings → Sync.
