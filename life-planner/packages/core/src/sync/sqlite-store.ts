// SQLite implementation of LocalStore (mobile). Written against the async API of expo-sqlite's
// SQLiteDatabase so the same code runs on iOS/Android and in Node tests (better-sqlite3 shim).
import type { AnyRow, LocalStore, SyncOp } from './types';

export interface SqlDb {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: (string | number | null)[]): Promise<unknown>;
  getFirstAsync<T>(sql: string, params: (string | number | null)[]): Promise<T | null>;
  getAllAsync<T>(sql: string, params: (string | number | null)[]): Promise<T[]>;
}

const SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS rows (entity TEXT NOT NULL, id TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL, PRIMARY KEY (entity, id));
CREATE INDEX IF NOT EXISTS rows_entity ON rows (entity, deleted);
CREATE TABLE IF NOT EXISTS ops (op_id TEXT PRIMARY KEY, seq INTEGER NOT NULL, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ops_seq ON ops (seq);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export class SqliteStore implements LocalStore {
  private ready: Promise<void>;
  private chain: Promise<unknown> = Promise.resolve();
  private depth = 0;
  constructor(private db: SqlDb) { this.ready = db.execAsync(SCHEMA); }

  async get(entity: string, id: string) {
    await this.ready;
    const r = await this.db.getFirstAsync<{ data: string }>('SELECT data FROM rows WHERE entity = ? AND id = ?', [entity, id]);
    return r ? (JSON.parse(r.data) as AnyRow) : undefined;
  }
  async put(entity: string, rows: AnyRow[]) {
    await this.ready;
    const write = async () => {
      for (const row of rows) await this.db.runAsync('INSERT OR REPLACE INTO rows (entity, id, deleted, data) VALUES (?, ?, ?, ?)', [entity, row.id, row.deleted_at ? 1 : 0, JSON.stringify(row)]);
    };
    if (rows.length > 1 && this.depth === 0) await this.transact(write); else await write();
  }
  async remove(entity: string, id: string) { await this.ready; await this.db.runAsync('DELETE FROM rows WHERE entity = ? AND id = ?', [entity, id]); }
  async ops() {
    await this.ready;
    return (await this.db.getAllAsync<{ data: string }>('SELECT data FROM ops ORDER BY seq', [])).map((r) => JSON.parse(r.data) as SyncOp);
  }
  async saveOp(op: SyncOp) { await this.ready; await this.db.runAsync('INSERT OR REPLACE INTO ops (op_id, seq, data) VALUES (?, ?, ?)', [op.op_id, op.seq, JSON.stringify(op)]); }
  async deleteOp(opId: string) { await this.ready; await this.db.runAsync('DELETE FROM ops WHERE op_id = ?', [opId]); }
  async getMeta<T>(key: string) {
    await this.ready;
    const r = await this.db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]);
    return r ? (JSON.parse(r.value) as T) : undefined;
  }
  async setMeta(key: string, value: unknown) { await this.ready; await this.db.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [key, JSON.stringify(value)]); }

  /** Serialised BEGIN/COMMIT; nested calls join the outer transaction. */
  async transact<T>(fn: () => Promise<T>): Promise<T> {
    await this.ready;
    if (this.depth > 0) return fn();
    const run = async () => {
      this.depth++;
      await this.db.execAsync('BEGIN IMMEDIATE');
      try { const out = await fn(); await this.db.execAsync('COMMIT'); return out; }
      catch (e) { await this.db.execAsync('ROLLBACK'); throw e; }
      finally { this.depth--; }
    };
    const p = this.chain.then(run, run);
    this.chain = p.catch(() => undefined);
    return p;
  }

  /** All live rows of an entity. */
  async all<T = AnyRow>(entity: string): Promise<T[]> {
    await this.ready;
    return (await this.db.getAllAsync<{ data: string }>('SELECT data FROM rows WHERE entity = ? AND deleted = 0', [entity])).map((r) => JSON.parse(r.data) as T);
  }
  async count(entity: string) {
    await this.ready;
    return (await this.db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM rows WHERE entity = ?', [entity]))?.n ?? 0;
  }
  /** Wipes every local table (sign-out). */
  async wipe() { await this.ready; await this.db.execAsync('DELETE FROM rows; DELETE FROM ops; DELETE FROM meta;'); }
}
