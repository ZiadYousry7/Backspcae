import type { AnyRow, LocalStore, SyncOp } from './types';

/** In-memory LocalStore (tests, SSR fallback). Transactions are serialized and roll back on error. */
export class MemoryStore implements LocalStore {
  tables = new Map<string, Map<string, AnyRow>>();
  opsMap = new Map<string, SyncOp>();
  meta = new Map<string, unknown>();
  private chain: Promise<unknown> = Promise.resolve();
  private depth = 0;

  private table(e: string) { let t = this.tables.get(e); if (!t) { t = new Map(); this.tables.set(e, t); } return t; }
  async get(entity: string, id: string) { const r = this.table(entity).get(id); return r ? structuredClone(r) : undefined; }
  async put(entity: string, rows: AnyRow[]) { for (const r of rows) this.table(entity).set(r.id, structuredClone(r)); }
  async remove(entity: string, id: string) { this.table(entity).delete(id); }
  async ops() { return [...this.opsMap.values()].map((o) => structuredClone(o)).sort((a, b) => a.seq - b.seq); }
  async saveOp(op: SyncOp) { this.opsMap.set(op.op_id, structuredClone(op)); }
  async deleteOp(id: string) { this.opsMap.delete(id); }
  async getMeta<T>(k: string) { return this.meta.get(k) as T | undefined; }
  async setMeta(k: string, v: unknown) { this.meta.set(k, structuredClone(v)); }
  all(entity: string) { return [...this.table(entity).values()]; }

  async transact<T>(fn: () => Promise<T>): Promise<T> {
    if (this.depth > 0) return fn(); // nested → same transaction
    const run = async () => {
      const snap = { t: structuredClone(this.tables), o: structuredClone(this.opsMap), m: structuredClone(this.meta) };
      this.depth++;
      try { return await fn(); }
      catch (e) { this.tables = snap.t; this.opsMap = snap.o; this.meta = snap.m; throw e; }
      finally { this.depth--; }
    };
    const p = this.chain.then(run, run);
    this.chain = p.catch(() => undefined);
    return p;
  }
}
