import Dexie, { type Table } from 'dexie';
import type { AnyRow, LocalStore, SyncOp } from '@lp/core';

interface StoredRow { entity: string; id: string; row: AnyRow }
interface MetaRow { key: string; value: unknown }

/** One IndexedDB database per signed-in user (`lp_<userId>`); deleted on sign-out. */
class LpDb extends Dexie {
  rows!: Table<StoredRow, [string, string]>;
  ops!: Table<SyncOp, string>;
  meta!: Table<MetaRow, string>;
  constructor(name: string) {
    super(name);
    this.version(1).stores({ rows: '[entity+id], entity', ops: 'op_id, seq', meta: 'key' });
  }
}

export const dbName = (userId: string) => `lp_${userId}`;

export class DexieStore implements LocalStore {
  readonly db: LpDb;
  constructor(userId: string) { this.db = new LpDb(dbName(userId)); }

  async get(entity: string, id: string) { return (await this.db.rows.get([entity, id]))?.row; }
  async put(entity: string, rows: AnyRow[]) { await this.db.rows.bulkPut(rows.map((row) => ({ entity, id: row.id, row }))); }
  async remove(entity: string, id: string) { await this.db.rows.delete([entity, id]); }
  async ops() { return this.db.ops.orderBy('seq').toArray(); }
  async saveOp(op: SyncOp) { await this.db.ops.put(op); }
  async deleteOp(opId: string) { await this.db.ops.delete(opId); }
  async getMeta<T>(key: string) { return (await this.db.meta.get(key))?.value as T | undefined; }
  async setMeta(key: string, value: unknown) { await this.db.meta.put({ key, value }); }
  transact<T>(fn: () => Promise<T>): Promise<T> {
    return this.db.transaction('rw', this.db.rows, this.db.ops, this.db.meta, fn);
  }

  /** All live rows of an entity (UI queries run locally → work offline). */
  async all<T = AnyRow>(entity: string): Promise<T[]> {
    const list = await this.db.rows.where('entity').equals(entity).toArray();
    return list.map((x) => x.row).filter((r) => !r.deleted_at) as T[];
  }
  async count(entity: string) { return this.db.rows.where('entity').equals(entity).count(); }
  close() { this.db.close(); }
}

export async function deleteUserDb(userId: string) {
  await Dexie.delete(dbName(userId));
}
