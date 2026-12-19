import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { SyncEngine } from '@lp/core';
import { DexieStore, deleteUserDb } from '@/lib/dexie-store';
import { FakeServer } from '../../../packages/core/test/fake-server';

const USER = '00000000-0000-0000-0000-0000000000bb';

describe('DexieStore (IndexedDB) with the sync engine', () => {
  it('persists rows and the op queue across a "browser restart" while offline, then syncs', async () => {
    const server = new FakeServer(); server.online = false;
    let store = new DexieStore(USER);
    let engine = new SyncEngine({ store, transport: server.transport(USER), userId: USER, isOnline: () => server.online });
    const t = await engine.create('tasks', { title: 'Written offline', status: 'todo' });
    await engine.update('tasks', t.id, { status: 'in_progress' });
    expect(await store.all('tasks')).toHaveLength(1);
    expect(await store.ops()).toHaveLength(1); // insert + update coalesced
    store.close();

    store = new DexieStore(USER); // reopen the same IndexedDB database
    engine = new SyncEngine({ store, transport: server.transport(USER), userId: USER, isOnline: () => server.online });
    expect((await store.get('tasks', t.id))?.status).toBe('in_progress');
    server.online = true;
    await engine.sync();
    expect(await store.ops()).toHaveLength(0);
    expect(server.get('tasks', t.id)).toMatchObject({ title: 'Written offline', status: 'in_progress' });
    store.close();
  });

  it('hides tombstones from queries and is wiped on sign-out', async () => {
    const store = new DexieStore(USER);
    await store.put('books', [{ id: 'a', title: 'Live' }, { id: 'b', title: 'Gone', deleted_at: new Date().toISOString() }]);
    expect((await store.all<{ title: string }>('books')).map((b) => b.title)).toEqual(['Live']);
    store.close();
    await deleteUserDb(USER);
    const fresh = new DexieStore(USER);
    expect(await fresh.count('books')).toBe(0);
    fresh.close();
  });

  it('keeps each user in a separate database', async () => {
    const a = new DexieStore('user-a'), b = new DexieStore('user-b');
    await a.put('journal_entries', [{ id: 'j1', body: 'private' }]);
    expect(await b.all('journal_entries')).toEqual([]);
    a.close(); b.close();
  });
});
