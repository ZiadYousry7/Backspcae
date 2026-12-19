import { describe, expect, it } from 'vitest';
import { MemoryStore, SyncEngine, backoffMs } from '../src';
import { FakeServer } from './fake-server';

const USER = '00000000-0000-0000-0000-0000000000aa';
let clock = 1_700_000_000_000;
const now = () => clock;

function device(server: FakeServer, online = { v: true }) {
  const store = new MemoryStore();
  const engine = new SyncEngine({ store, transport: server.transport(USER), userId: USER, isOnline: () => online.v && server.online, now });
  return { store, engine, online };
}

describe('SyncEngine — offline-first writes', () => {
  it('writes locally and queues an op while offline; syncs when back online', async () => {
    const server = new FakeServer(); server.online = false;
    const a = device(server);
    const t = await a.engine.create('tasks', { title: 'Buy dates', status: 'todo' });
    expect((await a.store.get('tasks', t.id))?.title).toBe('Buy dates');
    expect(await a.store.ops()).toHaveLength(1);
    await a.engine.sync();
    expect(a.engine.getStatus().state).toBe('offline');
    expect(a.engine.getStatus().pending).toBe(1);

    server.online = true;
    await a.engine.sync();
    expect(await a.store.ops()).toHaveLength(0);
    expect(server.get('tasks', t.id)?.title).toBe('Buy dates');
    expect((await a.store.get('tasks', t.id))?.version).toBe(1);
    expect(a.engine.getStatus().state).toBe('synced');
  });

  it('an offline-created task appears on a second device after sync', async () => {
    const server = new FakeServer();
    const phone = device(server); const web = device(server);
    phone.online.v = false;
    const t = await phone.engine.create('tasks', { title: 'Created on the plane' });
    await phone.engine.sync();
    expect(await web.store.get('tasks', t.id)).toBeUndefined();
    phone.online.v = true;
    await phone.engine.sync();
    await web.engine.sync();
    expect((await web.store.get('tasks', t.id))?.title).toBe('Created on the plane');
  });

  it('coalesces insert + updates into one insert, and insert + delete into nothing', async () => {
    const server = new FakeServer(); server.online = false;
    const a = device(server);
    const t = await a.engine.create('tasks', { title: 'v1' });
    await a.engine.update('tasks', t.id, { title: 'v2' });
    await a.engine.update('tasks', t.id, { notes: 'n' });
    const ops = await a.store.ops();
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ type: 'insert', patch: { title: 'v2', notes: 'n' } });

    const g = await a.engine.create('goals', { title: 'temp' });
    await a.engine.remove('goals', g.id);
    expect((await a.store.ops()).filter((o) => o.entity === 'goals')).toHaveLength(0);
    expect(await a.store.get('goals', g.id)).toBeUndefined();
  });

  it('never sends server-owned fields', async () => {
    const server = new FakeServer(); const a = device(server);
    const t = await a.engine.create('tasks', { title: 'x', owner_id: 'someone-else', version: 99, server_seq: 5 });
    const op = (await a.store.ops())[0]!;
    expect(op.patch).not.toHaveProperty('owner_id');
    expect(op.patch).not.toHaveProperty('version');
    await a.engine.sync();
    expect(server.get('tasks', t.id)?.owner_id).toBe(USER);
  });
});

describe('SyncEngine — conflicts (never silently overwrite)', () => {
  it('detects a concurrent edit of the same field and holds it for the user', async () => {
    const server = new FakeServer();
    const a = device(server); const b = device(server);
    const t = await a.engine.create('npd_costings', { notes: 'base' });
    await a.engine.sync(); await b.engine.sync();

    a.online.v = false; b.online.v = false;
    await a.engine.update('npd_costings', t.id, { notes: 'from A' });
    await b.engine.update('npd_costings', t.id, { notes: 'from B' });
    a.online.v = true; await a.engine.sync();
    b.online.v = true; await b.engine.sync();

    expect(server.get('npd_costings', t.id)?.notes).toBe('from A'); // B did not overwrite
    const conflicts = await b.engine.conflicts();
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]!.conflict?.fields).toEqual(['notes']);
    expect(b.engine.getStatus().conflicts).toBe(1);

    // later edits on the same record wait behind the conflict
    await b.engine.update('npd_costings', t.id, { notes: 'B again' });
    await b.engine.sync();
    expect(server.get('npd_costings', t.id)?.notes).toBe('from A');

    await b.engine.resolve(conflicts[0]!.op_id, 'keep_client');
    await b.engine.sync();
    expect(server.get('npd_costings', t.id)?.notes).toBe('B again');
  });

  it('keep_server discards the local change and restores the server row', async () => {
    const server = new FakeServer();
    const a = device(server); const b = device(server);
    const t = await a.engine.create('goals', { title: 'Save 100k' });
    await a.engine.sync(); await b.engine.sync();
    await a.engine.update('goals', t.id, { title: 'Save 150k' }); await a.engine.sync();
    await b.engine.update('goals', t.id, { title: 'Save 120k' }); await b.engine.sync();
    const [c] = await b.engine.conflicts();
    await b.engine.resolve(c!.op_id, 'keep_server');
    expect((await b.store.get('goals', t.id))?.title).toBe('Save 150k');
    expect(await b.store.ops()).toHaveLength(0);
  });

  it('merges non-overlapping concurrent edits', async () => {
    const server = new FakeServer();
    const a = device(server); const b = device(server);
    const t = await a.engine.create('tasks', { title: 'Plan launch', notes: null, priority: 'medium' });
    await a.engine.sync(); await b.engine.sync();
    await a.engine.update('tasks', t.id, { priority: 'urgent' });
    await b.engine.update('tasks', t.id, { notes: 'Call distributor' });
    await a.engine.sync(); await b.engine.sync(); await a.engine.sync();
    expect(server.get('tasks', t.id)).toMatchObject({ priority: 'urgent', notes: 'Call distributor' });
    expect(await a.store.get('tasks', t.id)).toMatchObject({ priority: 'urgent', notes: 'Call distributor' });
  });
});

describe('SyncEngine — failures, retries, restarts', () => {
  it('rolls back a rejected insert and records the reason', async () => {
    const server = new FakeServer();
    server.rejectWhen = (e, p) => (e === 'transactions' && p.currency === 'USD' ? 'Transaction currency USD does not match account currency EGP' : null);
    const a = device(server);
    const t = await a.engine.create('transactions', { amount_minor: 100, currency: 'USD' });
    await a.engine.sync();
    expect(await a.store.get('transactions', t.id)).toBeUndefined();
    const [rej] = await a.engine.rejections();
    expect(rej?.message).toMatch(/does not match/);
  });

  it('rolls back a rejected update to the last server values', async () => {
    const server = new FakeServer();
    const a = device(server);
    const p = await a.engine.create('npd_projects', { name: 'Bar', stage: 1 });
    await a.engine.sync();
    server.rejectWhen = (_e, patch) => ('stage' in patch ? 'Stage gate not met: Product description is required' : null);
    await a.engine.update('npd_projects', p.id, { stage: 2 });
    expect((await a.store.get('npd_projects', p.id))?.stage).toBe(2);   // optimistic
    await a.engine.sync();
    expect((await a.store.get('npd_projects', p.id))?.stage).toBe(1);   // server refused → restored
  });

  it('retries with exponential backoff after a server error', async () => {
    const server = new FakeServer(); server.failNextPush = 1;
    const a = device(server);
    await a.engine.create('habits', { name: 'Walk' });
    await a.engine.sync();
    const [op] = await a.store.ops();
    expect(op?.status).toBe('failed');
    expect(op?.attempts).toBe(1);
    expect(a.engine.getStatus().state).toBe('error');
    await a.engine.sync();                       // still inside backoff window → not sent
    expect(await a.store.ops()).toHaveLength(1);
    clock += 5_000;
    await a.engine.sync();
    expect(await a.store.ops()).toHaveLength(0);
  });

  it('backoff grows and is capped', () => {
    const fixed = () => 0.5;
    expect(backoffMs(1, 300_000, fixed)).toBe(1000);
    expect(backoffMs(4, 300_000, fixed)).toBe(8000);
    expect(backoffMs(30, 300_000, fixed)).toBe(300_000);
  });

  it('recovers in-flight ops after an app restart without duplicating (idempotent op_id)', async () => {
    const server = new FakeServer();
    const a = device(server);
    const t = await a.engine.create('tasks', { title: 'Crash test' });
    const [op] = await a.store.ops();
    // simulate: request reached the server, app crashed before the response was stored
    await server.transport(USER).push([op!]);
    await a.store.saveOp({ ...op!, status: 'inflight' });
    const restarted = new SyncEngine({ store: a.store, transport: server.transport(USER), userId: USER, now });
    await restarted.init();
    expect((await a.store.ops())[0]?.status).toBe('pending');
    await restarted.sync();
    expect(await a.store.ops()).toHaveLength(0);
    expect([...server.rows.values()].filter((r) => r.id === t.id)).toHaveLength(1);
  });

  it('keeps unsynced local edits visible when newer server rows are pulled (rebase)', async () => {
    const server = new FakeServer();
    const a = device(server); const b = device(server);
    const t = await a.engine.create('tasks', { title: 'T', notes: '' });
    await a.engine.sync(); await b.engine.sync();
    b.online.v = false;
    await b.engine.update('tasks', t.id, { notes: 'my offline note' });
    await a.engine.update('tasks', t.id, { title: 'T renamed' }); await a.engine.sync();
    server.online = true; b.online.v = true;
    // pull first (simulated by a pull-only transport round): b syncs → push merges, then pull
    await b.engine.sync();
    expect(await b.store.get('tasks', t.id)).toMatchObject({ title: 'T renamed', notes: 'my offline note' });
  });

  it('soft-deletes propagate as tombstones', async () => {
    const server = new FakeServer();
    const a = device(server); const b = device(server);
    const h = await a.engine.create('habits', { name: 'Gym' });
    await a.engine.sync(); await b.engine.sync();
    await a.engine.remove('habits', h.id); await a.engine.sync(); await b.engine.sync();
    expect((await b.store.get('habits', h.id))?.deleted_at).toBeTruthy();
  });

  it('records a sync log for monitoring', async () => {
    const server = new FakeServer(); const a = device(server);
    await a.engine.create('tasks', { title: 'x' }); await a.engine.sync();
    const [entry] = await a.engine.log();
    expect(entry).toMatchObject({ pushed: 1, applied: 1, rejected: 0 });
  });
});
