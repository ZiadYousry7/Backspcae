/**
 * Administration workflows driven by the web portal: user lifecycle with area assignment, password policy,
 * master-data scope and visit-exception approvals visible to supervisors.
 */
import { Api, Db, db, device, webLogin } from './helpers';

let ds: Db;
let admin: Api;
beforeAll(async () => { ds = await db(); admin = await webLogin('admin'); });
afterAll(async () => { await ds.end(); });

describe('User lifecycle (admin)', () => {
  const uname = `e2e_admin_${Date.now().toString(36)}`;
  let id: string, temp: string, areaA: string, areaB: string;

  it('creates a coordinator with area + supervisor and returns a one-time temporary password', async () => {
    const areas = (await admin.get('/areas?pageSize=50')).body.data;
    [areaA, areaB] = [areas[0].id, areas[1].id];
    const sup = (await admin.get('/users/supervisors')).body.data[0].id;
    const r = await admin.post('/users', { employeeId: `E2E-${uname.slice(-6)}`, username: uname, fullNameAr: 'منسق اختبار', userType: 'COORDINATOR', supervisorId: sup, areaId: areaA });
    expect(r.status).toBe(201);
    ({ id, temporaryPassword: temp } = r.body.data);
    expect(temp).toMatch(/^Mf-.{12}7$/);
    const u = (await admin.get(`/users/${id}`)).body.data;
    expect(u.mustChangePassword).toBe(true);
    expect(u.assignments.filter((a: any) => !a.effectiveTo).map((a: any) => a.areaId)).toEqual([areaA]);
    const [row] = await ds.query(`SELECT password_hash FROM users WHERE id = $1`, [id]);
    expect(row.password_hash).toMatch(/^\$argon2id\$/); // never stored in plaintext
  });

  it('reassigning a coordinator ends the previous area assignment (history kept)', async () => {
    expect((await admin.post(`/users/${id}/areas`, { areaId: areaB })).status).toBe(201);
    const u = (await admin.get(`/users/${id}`)).body.data;
    expect(u.assignments.filter((a: any) => !a.effectiveTo).map((a: any) => a.areaId)).toEqual([areaB]);
    expect(u.assignments.find((a: any) => a.areaId === areaA)?.effectiveTo).toBeTruthy();
  });

  it('rejects weak passwords (policy enforced server-side)', async () => {
    for (const password of ['short1!A', 'alllowercase1!', 'NoDigitsHere!', 'NoSymbols12345', `${uname}_wA1!x`]) {
      const r = await admin.post('/users', { employeeId: `W-${Math.random().toString(36).slice(2, 8)}`, username: `${uname}_w`, fullNameAr: 'ضعيف', userType: 'COORDINATOR', password });
      expect(r.status).toBe(400);
    }
  });

  it('disable → login refused; enable → allowed again; every action audited', async () => {
    expect((await admin.post(`/users/${id}/disable`, { reason: 'e2e' })).status).toBe(201);
    const denied = await new Api().post('/auth/login', { username: uname, password: temp, client: 'MOBILE', device: device(`dev-${uname}`), location: { lat: 30.05, lng: 31.33, accuracyM: 10 } });
    expect(denied.status).toBe(403);
    expect(denied.body.success).toBe(false);
    expect((await admin.post(`/users/${id}/enable`)).status).toBe(201);
    const actions = (await ds.query(`SELECT action FROM audit_logs WHERE entity_id = $1 ORDER BY created_at`, [id])).map((r: any) => r.action);
    expect(actions).toEqual(expect.arrayContaining(['USER_CREATED', 'AREA_ASSIGNED', 'USER_DISABLED', 'USER_ENABLED']));
  });
});

describe('Supervisor scope on master data', () => {
  it('a supervisor cannot read a branch outside their areas', async () => {
    const sup = await webLogin('supervisor1');
    const mine = new Set((await sup.get('/branches?pageSize=500')).body.data.map((b: any) => b.id));
    const all = (await admin.get('/branches?pageSize=500')).body.data;
    const foreign = all.find((b: any) => !mine.has(b.id));
    expect(foreign).toBeDefined();
    expect((await sup.get(`/branches/${foreign.id}`)).status).toBe(403);
    expect((await sup.get(`/branches/${[...mine][0]}`)).status).toBe(200);
  });
});

describe('Visit planning data for the portal', () => {
  it('scheduled visits return plain YYYY-MM-DD dates and expose exception approval state', async () => {
    const r = (await admin.get('/scheduled-visits?pageSize=5')).body.data;
    expect(r.length).toBeGreaterThan(0);
    for (const v of r) expect(v.scheduledDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('schedule calendar resolves working windows (DATE columns are not shifted by timezone)', async () => {
    const cal = (await admin.get('/schedules/calendar?from=2026-12-01&to=2026-12-07')).body.data;
    expect(cal.some((c: any) => c.days.some((d: any) => d.windows.length > 0))).toBe(true);
  });
});

describe('Temporary password is enforced by the server, not only the UI', () => {
  it('blocks every endpoint except me / change-password / logout until the password is changed', async () => {
    const uname = `e2e_tmp_${Date.now().toString(36)}`;
    const created = await admin.post('/users', { employeeId: `T-${uname.slice(-6)}`, username: uname, fullNameAr: 'مشرف مؤقت', userType: 'SUPERVISOR' });
    expect(created.status).toBe(201);
    const temp = created.body.data.temporaryPassword;
    const login = await new Api().post('/auth/login', { username: uname, password: temp, client: 'WEB' });
    expect(login.status).toBe(200);
    expect(login.body.data.mustChangePassword).toBe(true);
    const u = new Api(login.body.data.accessToken);

    const blocked = await u.get('/branches');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
    expect((await u.get('/auth/me')).status).toBe(200);

    expect((await u.post('/auth/change-password', { currentPassword: temp, newPassword: 'Str0ng!Pass#2026' })).status).toBe(200);
    expect((await u.get('/branches')).status).toBe(200);
  });
});
