// End-to-end: shared SyncEngine ↔ REAL local Supabase (Auth + PostgREST + RLS + sync RPCs).
// Requires `npm run db:start`. Keys are read from `supabase status`.
import { execSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { MemoryStore, SyncEngine, supabaseTransport } from '../../src';

const status = JSON.parse(execSync('npx supabase status -o json', { cwd: new URL('../../../../', import.meta.url).pathname, env: { ...process.env, DO_NOT_TRACK: '1' } })
  .toString().replace(/^[^{]*/, '')) as Record<string, string>;
const URL_ = status.API_URL!, ANON = status.ANON_KEY!, SERVICE = status.SERVICE_ROLE_KEY!;
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
const PASSWORD = 'Sync-Test-2026!';
const stamp = Date.now();

async function user(name: string) {
  const email = `${name}-${stamp}@itest.local`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } });
  if (error) throw error;
  return { id: data.user!.id, email };
}
async function device(email: string) {
  const client = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  const online = { v: true };
  const store = new MemoryStore();
  const engine = new SyncEngine({ store, userId: data.user.id, transport: supabaseTransport(client), isOnline: () => online.v });
  await engine.init();
  return { client, store, engine, online, userId: data.user.id };
}

let A: { id: string; email: string }, B: { id: string; email: string };
let orgA: string;
let phone: Awaited<ReturnType<typeof device>>, web: Awaited<ReturnType<typeof device>>, member: Awaited<ReturnType<typeof device>>;
let ownerClient: SupabaseClient;

beforeAll(async () => {
  A = await user('owner'); B = await user('member');
  phone = await device(A.email); web = await device(A.email); member = await device(B.email);
  ownerClient = phone.client;
  const { data } = await ownerClient.from('organizations').select('id').eq('owner_id', A.id).single();
  orgA = data!.id;
  const { error } = await ownerClient.from('org_members').insert({ org_id: orgA, user_id: B.id, role: 'team_member', owner_id: A.id });
  if (error) throw error;
}, 60_000);

describe('real Supabase sync', () => {
  it('offline-created task reaches a second device after reconnect', async () => {
    phone.online.v = false;
    const t = await phone.engine.create('tasks', { workspace: 'personal', title: 'Offline on the metro', priority: 'high', status: 'todo' });
    await phone.engine.sync();
    expect(phone.engine.getStatus()).toMatchObject({ state: 'offline', pending: 1 });
    phone.online.v = true;
    await phone.engine.sync();
    expect(phone.engine.getStatus()).toMatchObject({ state: 'synced', pending: 0 });
    expect((await phone.store.get('tasks', t.id))?.owner_id).toBe(A.id);
    await web.engine.sync();
    expect((await web.store.get('tasks', t.id))?.title).toBe('Offline on the metro');
  });

  it('detects a real concurrent edit and resolves it without data loss', async () => {
    const g = await phone.engine.create('goals', { title: 'Read 24 books', category: 'education' });
    await phone.engine.sync(); await web.engine.sync();
    phone.online.v = false; web.online.v = false;
    await phone.engine.update('goals', g.id, { title: 'Read 30 books' });
    await web.engine.update('goals', g.id, { title: 'Read 36 books' });
    phone.online.v = true; await phone.engine.sync();
    web.online.v = true; await web.engine.sync();
    const [c] = await web.engine.conflicts();
    expect(c?.conflict?.fields).toEqual(['title']);
    const server = await ownerClient.from('goals').select('title').eq('id', g.id).single();
    expect(server.data?.title).toBe('Read 30 books');
    await web.engine.resolve(c!.op_id, 'keep_client');
    await web.engine.sync();
    await phone.engine.sync();
    expect((await phone.store.get('goals', g.id))?.title).toBe('Read 36 books');
  });

  it('never syncs personal data to a work colleague; work tasks are shared by assignment', async () => {
    const personal = await phone.engine.create('tasks', { workspace: 'personal', title: 'Doctor appointment' });
    const journal = await phone.engine.create('journal_entries', { entry_date: '2026-12-19', body: 'private' });
    const work = await phone.engine.create('tasks', { workspace: 'work', org_id: orgA, title: 'Draft Q1 budget', assignee_id: B.id, due_date: '2027-01-10' });
    await phone.engine.sync();
    await member.engine.sync();
    expect(await member.store.get('tasks', personal.id)).toBeUndefined();
    expect(await member.store.get('journal_entries', journal.id)).toBeUndefined();
    expect((await member.store.get('tasks', work.id))?.title).toBe('Draft Q1 budget');
  });

  it('server rejects a forbidden offline change and the device rolls it back', async () => {
    const all = member.store.all('tasks');
    const work = all.find((t) => t.title === 'Draft Q1 budget')!;
    await member.engine.update('tasks', work.id, { due_date: '2027-03-01' });   // assignee may not move deadline
    await member.engine.sync();
    expect((await member.store.get('tasks', work.id))?.due_date).toBe('2027-01-10');
    const [rej] = await member.engine.rejections();
    expect(rej?.message).toMatch(/Only the task manager can change field "due_date"/);
    await member.engine.update('tasks', work.id, { status: 'in_progress', actual_min: 45 });
    await member.engine.sync();
    expect(member.engine.getStatus().pending).toBe(0);
  });

  it('assignment produced a server-side notification that synced to the assignee', async () => {
    const notes = member.store.all('notifications');
    expect(notes.some((n) => n.kind === 'task_assigned')).toBe(true);
  });
});
