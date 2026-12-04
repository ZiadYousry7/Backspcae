/**
 * Security tests (specification section 22): unauthorized access, invalid tokens, token replay, GPS spoofing,
 * device changes, role escalation, malicious uploads, mass assignment, injection, lockout and data scope.
 */
import * as crypto from 'crypto';
import { localDate } from '../src/common/time';
import { Api, Db, PASSWORD, db, device, jpeg, sha256, uuid, webLogin } from './helpers';

let ds: Db;
const MAADI = { lat: 29.9602, lng: 31.2569 };
const NASR = { lat: 30.0566, lng: 31.3302 };
const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

beforeAll(async () => {
  ds = await db();
  const ids = await ds.query(`SELECT id FROM users WHERE username IN ('coord2','coord3')`);
  for (const u of ids) await ds.query(`INSERT INTO schedule_exceptions (coordinator_id, date, type, start_time, end_time, reason) VALUES ($1, $2, 'CUSTOM_HOURS', '00:00', '23:59', 'e2e-security')`, [u.id, localDate()]);
});
afterAll(async () => { await ds.end(); });

async function mobileLogin(username: string, uid: string, loc: { lat: number; lng: number }, extra: object = {}) {
  return new Api().post('/auth/login', { username, password: PASSWORD, client: 'MOBILE', device: device(uid), location: { ...loc, accuracyM: 10 }, ...extra });
}

describe('Unauthorized API access & invalid tokens', () => {
  it('rejects requests without a token', async () => {
    for (const p of ['/users', '/dashboard', '/transactions/stock', '/tracking/live', '/mobile/bootstrap']) expect((await new Api().get(p)).status).toBe(401);
  });
  it('rejects forged / malformed / alg=none tokens', async () => {
    const forged = jwtSign({ sub: uuid(), typ: 'access', cl: 'WEB' }, 'not-the-server-secret');
    const none = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ sub: uuid(), typ: 'access', cl: 'WEB', exp: 9999999999 })}.`;
    for (const t of [forged, none, 'garbage', '']) expect((await new Api(t).get('/users')).status).toBe(401);
  });
  it('detects refresh-token reuse and revokes the whole token family', async () => {
    const l = await new Api().post('/auth/login', { username: 'manager', password: PASSWORD, client: 'WEB' });
    const r1 = await new Api().post('/auth/refresh', { refreshToken: l.body.data.refreshToken });
    expect(r1.status).toBe(200);
    const replay = await new Api().post('/auth/refresh', { refreshToken: l.body.data.refreshToken });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('TOKEN_REUSED');
    // the legitimately rotated token is now revoked too (attacker and victim both logged out)
    expect((await new Api().post('/auth/refresh', { refreshToken: r1.body.data.refreshToken })).status).toBe(401);
    expect((await new Api(r1.body.data.accessToken).get('/users')).status).toBe(401);
  });
  it('locks the account after repeated failed passwords', async () => {
    let last: any;
    for (let i = 0; i < 6; i++) last = await new Api().post('/auth/login', { username: 'coord4', password: 'wrong-password', client: 'MOBILE' });
    expect(last.status).toBe(423);
    expect((await mobileLogin('coord4', 'DEMO-DEVICE-COORD4', MAADI)).body.error.code).toBe('ACCOUNT_LOCKED');
  });
  it('does not reveal whether a username exists', async () => {
    const a = await new Api().post('/auth/login', { username: 'no-such-user', password: 'x', client: 'WEB' });
    const b = await new Api().post('/auth/login', { username: 'admin', password: 'wrong', client: 'WEB' });
    expect(a.status).toBe(401);
    expect(a.body.error.code).toBe(b.body.error.code);
  });
});

describe('Client separation & role escalation', () => {
  it('coordinators cannot use the web portal; web users cannot use mobile endpoints', async () => {
    const w = await new Api().post('/auth/login', { username: 'coord2', password: PASSWORD, client: 'WEB' });
    expect(w.status).toBe(403);
    expect(w.body.error.code).toBe('CLIENT_NOT_ALLOWED');
    const admin = await webLogin('admin');
    expect((await admin.post('/sessions/start', { location: { ...MAADI, accuracyM: 5 } })).status).toBe(403);
  });
  it('supervisor cannot escalate privileges or manage roles', async () => {
    const sup = await webLogin('supervisor1');
    const [c] = await ds.query(`SELECT id FROM users WHERE username = 'coord1'`);
    expect((await sup.patch(`/users/${c.id}`, { roleCodes: ['ADMIN'] })).status).toBe(403);
    expect((await sup.post('/roles', { code: 'HACK', nameAr: 'x', nameEn: 'x', permissions: ['scope.all'] })).status).toBe(403);
    expect((await sup.put('/settings/geo.max_accuracy_m', { value: 100000 })).status).toBe(403);
  });
  it('management (no roles.manage) cannot assign roles', async () => {
    const mgr = await webLogin('manager');
    const [c] = await ds.query(`SELECT id FROM users WHERE username = 'coord1'`);
    expect((await mgr.patch(`/users/${c.id}`, { roleCodes: ['ADMIN'] })).status).toBe(403);
  });
  it('supervisors only see their own team', async () => {
    const sup2 = await webLogin('supervisor2');
    const [c] = await ds.query(`SELECT id FROM users WHERE username = 'coord1'`);
    expect((await sup2.get(`/users/${c.id}`)).status).toBe(403);
    const list = await sup2.get(`/transactions/stock?coordinatorId=${c.id}`);
    expect(list.status).toBe(200);
    expect((list.body.data.items ?? list.body.data).length).toBe(0);
    expect((await sup2.get(`/tracking/history?userId=${c.id}&from=${new Date(Date.now() - 3600e3).toISOString()}&to=${new Date().toISOString()}`)).status).toBe(403);
  });
});

describe('GPS spoofing & device control', () => {
  it('corroborated spoofing indicators block login (RESTRICTED) and are recorded', async () => {
    const r = await mobileLogin('coord2', 'DEMO-DEVICE-COORD2', NASR, { location: { ...NASR, accuracyM: 10, isMocked: true }, signals: { isEmulator: true } });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('LOCATION_RISK_RESTRICTED');
    const ev = await ds.query(`SELECT level FROM security_events e JOIN users u ON u.id = e.user_id WHERE u.username = 'coord2' ORDER BY e.created_at DESC LIMIT 1`);
    expect(ev[0].level).toBe('RESTRICTED');
  });
  it('a single spoofing signal (mock location) quarantines the data for review instead of auto-accepting it', async () => {
    const l = await mobileLogin('coord2', 'DEMO-DEVICE-COORD2', NASR);
    expect(l.status).toBe(200);
    const c = new Api(l.body.data.accessToken);
    const s = await c.post('/sessions/start', { location: { ...NASR, accuracyM: 10, isMocked: true } });
    expect([201, 403]).toContain(s.status);
    if (s.status === 201) {
      const boot = (await c.get('/mobile/bootstrap')).body.data;
      const v = boot.visits.find((x: any) => x.status === 'PLANNED');
      const b = boot.branches.find((x: any) => x.id === v.branchId);
      const r = await c.post('/visits/start', { clientEventId: uuid(), scheduledVisitId: v.id, location: { lat: b.lat, lng: b.lng, accuracyM: 5, isMocked: true } });
      expect(r.status).toBe(201);
      expect(r.body.data.status).toBe('REQUIRES_REVIEW');
      const [vis] = await ds.query(`SELECT verification_status FROM visits WHERE id = $1`, [r.body.data.entityId]);
      expect(vis.verification_status).toBe('REQUIRES_REVIEW'); // excluded from KPIs until a reviewer decides
      const flagged = await ds.query(`SELECT 1 FROM security_events e JOIN users u ON u.id = e.user_id WHERE u.username = 'coord2' AND e.reasons::text LIKE '%MOCK_LOCATION%'`);
      expect(flagged.length).toBeGreaterThan(0);
      await c.post(`/sessions/${s.body.data.session?.id ?? s.body.data.id}/end`, {});
    }
  });
  it('a revoked device can no longer be used', async () => {
    const admin = await webLogin('admin');
    const [d] = await ds.query(`SELECT id FROM devices WHERE device_uid = 'DEMO-DEVICE-COORD3'`);
    const HELIO = (await ds.query(`SELECT ST_Y(b.location) AS lat, ST_X(b.location) AS lng FROM branches b JOIN areas a ON a.id = b.area_id WHERE a.code = 'CAI-HELIO' LIMIT 1`))[0];
    const login = await mobileLogin('coord3', 'DEMO-DEVICE-COORD3', HELIO);
    expect(login.status).toBe(200);
    expect((await admin.post(`/devices/${d.id}/revoke`, { note: 'lost phone' })).status).toBeLessThan(300);
    expect((await new Api(login.body.data.accessToken).get('/mobile/bootstrap')).status).toBe(401);
    expect((await mobileLogin('coord3', 'DEMO-DEVICE-COORD3', HELIO)).status).toBe(403);
  });
});

describe('Uploads & input validation', () => {
  let c: Api;
  beforeAll(async () => {
    const l = await mobileLogin('coord2', 'DEMO-DEVICE-COORD2', NASR);
    c = new Api(l.body.data.accessToken);
  });
  const meta = (buf: Buffer) => ({ clientAttachmentId: uuid(), sha256: sha256(buf), capturedAt: new Date().toISOString(), captureSource: 'CAMERA' });
  it('rejects executables disguised as images (content sniffing, not extension)', async () => {
    const exe = Buffer.concat([Buffer.from('MZ'), crypto.randomBytes(2000)]);
    const r = await c.upload('/attachments', exe, meta(exe), 'photo.jpg', 'image/jpeg');
    expect(r.status).toBe(415);
  });
  it('rejects SVG / HTML payloads', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect((await c.upload('/attachments', svg, meta(svg), 'x.svg', 'image/svg+xml')).status).toBe(415);
  });
  it('rejects a file whose checksum does not match (tampered in transit)', async () => {
    const img = jpeg();
    const r = await c.upload('/attachments', img, { ...meta(img), sha256: sha256('something else') });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('CHECKSUM_MISMATCH');
  });
  it('rejects oversized files', async () => {
    const big = jpeg(11 * 1024 * 1024);
    expect([413, 422]).toContain((await c.upload('/attachments', big, meta(big))).status);
  });
  it('rejects mass-assignment of server-controlled fields', async () => {
    const r = await c.post('/stock', { clientEventId: uuid(), visitId: uuid(), skuId: uuid(), quantity: 1, unitCode: 'PCS', location: { ...NASR, accuracyM: 5 }, status: 'ACCEPTED', countsForKpi: true });
    expect(r.status).toBe(400);
  });
  it('treats injection attempts as plain data', async () => {
    const admin = await webLogin('admin');
    const r = await admin.get(`/users?search=${encodeURIComponent("' OR 1=1; DROP TABLE users; --")}`);
    expect(r.status).toBe(200);
    expect((r.body.data.items ?? r.body.data).length).toBe(0);
    expect((await ds.query(`SELECT count(*)::int AS n FROM users`))[0].n).toBeGreaterThan(5);
  });
  it('returns generic errors without stack traces', async () => {
    const admin = await webLogin('admin');
    const r = await admin.get('/transactions/stock/not-a-uuid');
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).not.toMatch(/at \w+ \(|node_modules|QueryFailedError/);
  });
  it('sets security headers', async () => {
    const r = await new Api().get('/health/live');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-powered-by']).toBeUndefined();
  });
});

function jwtSign(payload: object, secret: string) {
  const h = b64url({ alg: 'HS256', typ: 'JWT' });
  const p = b64url({ ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600 });
  const s = crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${s}`;
}
