import type { AnyRow, LocalStore, OpType, PushResult, Rejection, SyncLogEntry, SyncOp, SyncStatus, Transport } from './types';

export interface EngineOptions {
  store: LocalStore;
  transport: Transport;
  userId: string;
  isOnline?: () => boolean;
  now?: () => number;
  uuid?: () => string;
  batchSize?: number;
  pullLimit?: number;
  maxBackoffMs?: number;
}

const SERVER_FIELDS = new Set(['owner_id', 'version', 'server_seq', 'updated_at']);
const cleanPatch = (p: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(p).filter(([k, v]) => !SERVER_FIELDS.has(k) && k !== 'id' && v !== undefined));

export const backoffMs = (attempts: number, max = 300_000, rnd = Math.random) =>
  Math.min(max, 1000 * 2 ** Math.max(0, attempts - 1)) * (0.8 + rnd() * 0.4);

class NetworkError extends Error {}
export const isNetworkError = (e: unknown) =>
  e instanceof NetworkError || (e instanceof TypeError) || /fetch|network|timeout|offline|ECONN|503|502|504/i.test(String((e as Error)?.message ?? e));

/**
 * Offline-first sync engine shared by web and mobile.
 * - Writes are local-first: row + outbox op are committed in one local transaction.
 * - Push is idempotent (op_id); conflicts are held for a human decision; rejections are rolled back.
 * - Pull applies server rows, re-basing any still-pending local changes on top.
 */
export class SyncEngine {
  private o: Required<EngineOptions>;
  private running: Promise<void> | null = null;
  private listeners = new Set<(s: SyncStatus) => void>();
  private status: SyncStatus = { state: 'idle', online: true, pending: 0, conflicts: 0, lastSyncAt: null, lastError: null };
  private rowListeners = new Set<(entity: string) => void>();

  constructor(opts: EngineOptions) {
    this.o = {
      isOnline: () => true, now: () => Date.now(), uuid: () => crypto.randomUUID(),
      batchSize: 100, pullLimit: 500, maxBackoffMs: 300_000, ...opts,
    };
  }

  // ------------------------------ status ------------------------------
  onStatus(fn: (s: SyncStatus) => void) { this.listeners.add(fn); fn(this.status); return () => this.listeners.delete(fn); }
  /** Notified after local or remote rows change (UI re-query hook). */
  onRows(fn: (entity: string) => void) { this.rowListeners.add(fn); return () => this.rowListeners.delete(fn); }
  getStatus() { return this.status; }
  private emitRows(entities: Iterable<string>) { for (const e of new Set(entities)) for (const l of this.rowListeners) l(e); }
  private async refreshStatus(patch: Partial<SyncStatus> = {}) {
    const ops = await this.o.store.ops();
    this.status = {
      ...this.status, ...patch,
      online: this.o.isOnline(),
      pending: ops.filter((x) => x.status !== 'conflict').length,
      conflicts: ops.filter((x) => x.status === 'conflict').length,
    };
    if (!this.status.online && this.status.state !== 'syncing') this.status.state = 'offline';
    for (const l of this.listeners) l(this.status);
  }

  /** Call once at startup: recovers ops interrupted by a crash/restart. */
  async init() {
    const ops = await this.o.store.ops();
    for (const op of ops.filter((x) => x.status === 'inflight')) await this.o.store.saveOp({ ...op, status: 'pending' });
    const last = await this.o.store.getMeta<string>('last_sync_at');
    await this.refreshStatus({ lastSyncAt: last ?? null });
  }

  // ------------------------------ writes ------------------------------
  private async nextSeq() {
    const n = ((await this.o.store.getMeta<number>('op_seq')) ?? 0) + 1;
    await this.o.store.setMeta('op_seq', n);
    return n;
  }

  async create(entity: string, values: Record<string, unknown> & { id?: string }): Promise<AnyRow> {
    const id = values.id ?? this.o.uuid();
    return this.write(entity, id, 'insert', { ...values, id });
  }
  async update(entity: string, id: string, patch: Record<string, unknown>): Promise<AnyRow> {
    return this.write(entity, id, 'update', patch);
  }
  async remove(entity: string, id: string): Promise<void> {
    await this.write(entity, id, 'delete', {});
  }

  private async write(entity: string, id: string, type: OpType, values: Record<string, unknown>): Promise<AnyRow> {
    const nowIso = new Date(this.o.now()).toISOString();
    const result = await this.o.store.transact(async () => {
      const cur = await this.o.store.get(entity, id);
      if (type !== 'insert' && !cur) throw new Error(`${entity} ${id} not found locally`);
      if (type === 'insert' && cur && !cur.deleted_at) throw new Error(`${entity} ${id} already exists`);
      const patch = cleanPatch(type === 'delete' ? { deleted_at: nowIso } : values);
      const row: AnyRow = type === 'insert'
        ? { created_at: nowIso, ...patch, id, owner_id: this.o.userId, version: 0, deleted_at: null }
        : { ...cur!, ...patch };

      const ops = (await this.o.store.ops()).filter((x) => x.entity === entity && x.entity_id === id);
      const last = ops[ops.length - 1];
      const coalescable = last && last.status === 'pending';

      if (coalescable && last.type === 'insert' && type === 'delete') {
        // created and deleted before ever reaching the server → nothing to sync
        await this.o.store.deleteOp(last.op_id);
        await this.o.store.remove(entity, id);
        return row;
      }
      if (coalescable && last.type !== 'delete') {
        const merged: SyncOp = {
          ...last,
          type: last.type === 'insert' ? 'insert' : type === 'delete' ? 'delete' : 'update',
          patch: { ...last.patch, ...patch },
          base: last.type === 'insert' ? undefined : { ...pick(cur!, Object.keys(patch)), ...(last.base ?? {}) },
          local_ts: nowIso,
        };
        await this.o.store.saveOp(merged);
      } else {
        await this.o.store.saveOp({
          op_id: this.o.uuid(), seq: await this.nextSeq(), entity, entity_id: id, type, patch,
          base: type === 'insert' ? undefined : pick(cur!, Object.keys(patch)),
          base_version: type === 'insert' ? undefined : (cur!.version as number | undefined),
          user_id: this.o.userId, local_ts: nowIso, status: 'pending', attempts: 0, next_attempt_at: 0,
        });
      }
      await this.o.store.put(entity, [row]);
      return row;
    });
    this.emitRows([entity]);
    void this.refreshStatus();
    return result;
  }

  // ------------------------------- sync -------------------------------
  /** Push then pull. Concurrent calls share the same run. */
  sync(): Promise<void> {
    if (!this.running) this.running = this.run().finally(() => { this.running = null; });
    return this.running;
  }

  private async run() {
    const started = this.o.now();
    const log: SyncLogEntry = { at: new Date(started).toISOString(), pushed: 0, applied: 0, conflicts: 0, rejected: 0, pulled: 0, ms: 0 };
    if (!this.o.isOnline()) { await this.refreshStatus({ state: 'offline' }); return; }
    await this.refreshStatus({ state: 'syncing' });
    try {
      await this.push(log);
      await this.pull(log);
      const at = new Date(this.o.now()).toISOString();
      await this.o.store.setMeta('last_sync_at', at);
      await this.refreshStatus({ state: 'synced', lastSyncAt: at, lastError: null });
    } catch (e) {
      log.error = String((e as Error).message ?? e);
      await this.refreshStatus({ state: this.o.isOnline() ? 'error' : 'offline', lastError: log.error });
    } finally {
      log.ms = this.o.now() - started;
      const hist = (await this.o.store.getMeta<SyncLogEntry[]>('sync_log')) ?? [];
      await this.o.store.setMeta('sync_log', [log, ...hist].slice(0, 50));
    }
  }

  /** Ops eligible now: pending, due, and not behind a conflict on the same record. */
  private async eligible(): Promise<SyncOp[]> {
    const ops = (await this.o.store.ops()).sort((a, b) => a.seq - b.seq);
    const blocked = new Set<string>();
    const out: SyncOp[] = [];
    for (const op of ops) {
      const key = `${op.entity}:${op.entity_id}`;
      if (op.status === 'conflict') { blocked.add(key); continue; }
      if (blocked.has(key)) continue;
      if ((op.status === 'pending' || op.status === 'failed') && op.next_attempt_at <= this.o.now()) out.push(op);
      blocked.add(key); // only the first op per record per round
    }
    return out;
  }

  private async push(log: SyncLogEntry) {
    for (let round = 0; round < 50; round++) {
      const batch = (await this.eligible()).slice(0, this.o.batchSize);
      if (!batch.length) return;
      for (const op of batch) await this.o.store.saveOp({ ...op, status: 'inflight' });
      let results: PushResult[];
      try {
        results = await this.o.transport.push(batch.map(({ op_id, entity, entity_id, type, patch, base, base_version }) =>
          ({ op_id, entity, entity_id, type, patch, base, base_version })));
      } catch (e) {
        for (const op of batch) {
          const attempts = op.attempts + 1;
          await this.o.store.saveOp({ ...op, status: 'failed', attempts, last_error: String((e as Error).message ?? e),
            next_attempt_at: this.o.now() + backoffMs(attempts, this.o.maxBackoffMs) });
        }
        throw e;
      }
      log.pushed += batch.length;
      const byId = new Map(results.map((r) => [r.op_id, r]));
      const touched: string[] = [];
      for (const op of batch) {
        const r = byId.get(op.op_id);
        if (!r) { await this.o.store.saveOp({ ...op, status: 'pending' }); continue; }
        touched.push(op.entity);
        await this.o.store.transact(async () => {
          if (r.status === 'applied') {
            log.applied++;
            await this.o.store.deleteOp(op.op_id);
            await this.applyServerRow(op.entity, r.row);
          } else if (r.status === 'conflict') {
            log.conflicts++;
            await this.o.store.saveOp({ ...op, status: 'conflict', conflict: { fields: r.fields, server_row: r.row } });
          } else {
            log.rejected++;
            await this.o.store.deleteOp(op.op_id);
            await this.rollback(op);
            const rej: Rejection = { op_id: op.op_id, entity: op.entity, entity_id: op.entity_id, type: op.type,
              message: r.message, code: r.code, at: new Date(this.o.now()).toISOString() };
            const list = (await this.o.store.getMeta<Rejection[]>('rejections')) ?? [];
            await this.o.store.setMeta('rejections', [rej, ...list].slice(0, 50));
          }
        });
      }
      this.emitRows(touched);
    }
  }

  /** Undo a rejected local change so the UI never shows data the server refused. */
  private async rollback(op: SyncOp) {
    const later = (await this.o.store.ops()).filter((x) => x.entity === op.entity && x.entity_id === op.entity_id);
    if (op.type === 'insert') {
      for (const x of later) await this.o.store.deleteOp(x.op_id); // children of a refused insert cannot apply
      await this.o.store.remove(op.entity, op.entity_id);
      return;
    }
    const cur = await this.o.store.get(op.entity, op.entity_id);
    if (!cur) return;
    const restored = { ...cur, ...(op.base ?? {}) };
    if (op.type === 'delete') restored.deleted_at = (op.base?.deleted_at as string | null | undefined) ?? null;
    await this.o.store.put(op.entity, [this.rebase(restored, later)]);
  }

  /** Server row + still-pending local patches (so unsynced edits stay visible). */
  private rebase(serverRow: AnyRow, pending: SyncOp[]): AnyRow {
    return pending.reduce<AnyRow>((row, op) => ({ ...row, ...op.patch }), serverRow);
  }

  private async applyServerRow(entity: string, row: AnyRow) {
    const pending = (await this.o.store.ops()).filter((x) => x.entity === entity && x.entity_id === row.id);
    const local = await this.o.store.get(entity, row.id);
    if (!pending.length && local && (local.version ?? 0) > (row.version ?? 0)) return; // stale echo
    await this.o.store.put(entity, [this.rebase(row, pending)]);
  }

  private async pull(log: SyncLogEntry) {
    let cursor = (await this.o.store.getMeta<number>('cursor')) ?? 0;
    for (let page = 0; page < 1000; page++) {
      const res = await this.o.transport.pull(cursor, this.o.pullLimit);
      const touched: string[] = [];
      await this.o.store.transact(async () => {
        for (const { entity, row } of res.rows) { await this.applyServerRow(entity, row); touched.push(entity); }
        await this.o.store.setMeta('cursor', res.cursor);
      });
      log.pulled += res.rows.length;
      this.emitRows(touched);
      if (!res.has_more || res.cursor === cursor) return;
      cursor = res.cursor;
    }
  }

  // ---------------------------- conflicts -----------------------------
  async conflicts(): Promise<SyncOp[]> { return (await this.o.store.ops()).filter((x) => x.status === 'conflict'); }
  async rejections(): Promise<Rejection[]> { return (await this.o.store.getMeta<Rejection[]>('rejections')) ?? []; }
  async log(): Promise<SyncLogEntry[]> { return (await this.o.store.getMeta<SyncLogEntry[]>('sync_log')) ?? []; }

  /**
   * keep_server: discard my change. keep_client: re-send my values against the server's current values.
   * merged: send the given values (user edited a merge).
   */
  async resolve(opId: string, choice: 'keep_server' | 'keep_client' | { merged: Record<string, unknown> }) {
    const op = (await this.o.store.ops()).find((x) => x.op_id === opId && x.status === 'conflict');
    if (!op?.conflict) throw new Error('Conflict not found');
    const server = op.conflict.server_row;
    await this.o.store.transact(async () => {
      // later queued edits of the same record were based on my unsynced state → fold them in
      const later = (await this.o.store.ops()).filter((x) => x.entity === op.entity && x.entity_id === op.entity_id && x.op_id !== op.op_id);
      await this.o.store.deleteOp(op.op_id);
      if (choice === 'keep_server') {
        for (const x of later) await this.o.store.deleteOp(x.op_id);
        await this.applyServerRow(op.entity, server);
        return;
      }
      for (const x of later) await this.o.store.deleteOp(x.op_id);
      const mine = later.reduce<Record<string, unknown>>((p, x) => ({ ...p, ...x.patch }), { ...op.patch });
      const patch = choice === 'keep_client' ? mine : cleanPatch(choice.merged);
      await this.o.store.saveOp({
        ...op, op_id: this.o.uuid(), seq: await this.nextSeq(), type: op.type === 'delete' ? 'delete' : 'update', patch,
        base: pick(server, Object.keys(patch)), base_version: server.version as number | undefined,
        status: 'pending', attempts: 0, next_attempt_at: 0, conflict: undefined, last_error: undefined,
      });
      await this.o.store.put(op.entity, [{ ...server, ...patch }]);
    });
    this.emitRows([op.entity]);
    await this.refreshStatus();
  }
}

function pick(row: AnyRow, keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, row[k] ?? null]));
}
