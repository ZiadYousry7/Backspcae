import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { SqliteStore, SyncEngine, type SqlDb } from '../src';
import { FakeServer } from './fake-server';

/** better-sqlite3 behind the expo-sqlite async API. */
function shim(path = ':memory:'): SqlDb & { raw: Database.Database } {
  const raw = new Database(path);
  return {
    raw,
    execAsync: async (sql) => { raw.exec(sql); },
    runAsync: async (sql, p) => raw.prepare(sql).run(...p),
    getFirstAsync: async <T,>(sql: string, p: (string | number | null)[]) => (raw.prepare(sql).get(...p) as T) ?? null,
    getAllAsync: async <T,>(sql: string, p: (string | number | null)[]) => raw.prepare(sql).all(...p) as T[],
  };
}
const USER = '00000000-0000-0000-0000-0000000000cc';

describe('SqliteStore', () => {
  it('runs the full offline → online sync cycle', async () => {
    const server = new FakeServer(); server.online = false;
    const store = new SqliteStore(shim());
    const engine = new SyncEngine({ store, transport: server.transport(USER), userId: USER, isOnline: () => server.online });
    const t = await engine.create('tasks', { title: 'From the phone', status: 'todo' });
    await engine.update('tasks', t.id, { priority: 'high' });
    expect(await store.ops()).toHaveLength(1);
    server.online = true;
    await engine.sync();
    expect(await store.ops()).toHaveLength(0);
    expect(server.get('tasks', t.id)).toMatchObject({ title: 'From the phone', priority: 'high' });
    expect((await store.get('tasks', t.id))?.version).toBe(1);
  });

  it('survives an app restart (same database file)', async () => {
    const file = `/tmp/lp-sqlite-${Date.now()}.db`;
    const a = new SqliteStore(shim(file));
    await a.put('books', [{ id: 'b1', title: 'Atomic Habits' }]);
    await a.setMeta('cursor', 42);
    const b = new SqliteStore(shim(file));
    expect((await b.get('books', 'b1'))?.title).toBe('Atomic Habits');
    expect(await b.getMeta('cursor')).toBe(42);
  });

  it('rolls back a failed transaction and keeps tombstones out of queries', async () => {
    const store = new SqliteStore(shim());
    await expect(store.transact(async () => { await store.put('goals', [{ id: 'g1', title: 'x' }]); throw new Error('boom'); })).rejects.toThrow('boom');
    expect(await store.get('goals', 'g1')).toBeUndefined();
    await store.put('goals', [{ id: 'g2', title: 'live' }, { id: 'g3', title: 'gone', deleted_at: '2026-01-01T00:00:00Z' }]);
    expect((await store.all<{ id: string }>('goals')).map((g) => g.id)).toEqual(['g2']);
    expect(await store.count('goals')).toBe(2);
    await store.wipe();
    expect(await store.count('goals')).toBe(0);
  });

  it('serialises concurrent transactions', async () => {
    const store = new SqliteStore(shim());
    await Promise.all(Array.from({ length: 10 }, (_, i) => store.transact(async () => { await store.setMeta(`k${i}`, i); await store.put('tasks', [{ id: `t${i}`, title: String(i) }]); })));
    expect(await store.count('tasks')).toBe(10);
  });
});
