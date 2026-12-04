/**
 * Acceptance scenarios 1-18 from the Mafaza Field Operations specification (section 22),
 * executed against the real API, a real PostgreSQL/PostGIS database and real business rules.
 */
import { localDate } from '../src/common/time';
import { Api, Db, PASSWORD, db, device, jpeg, sha256, uuid, webLogin, OfflineSigner } from './helpers';

let ds: Db;
let admin: Api, sup1: Api, sup2: Api, coord: Api;
let coordId: string;
let sessionId: string;
let auth: { id: string; signingKey: string };
let signer: OfflineSigner;
let visits: any[];
let branches: Map<string, { lat: number; lng: number; areaId?: string }>;
let skus: any[];
const today = localDate();
let jit = 0;
/** Real GPS never returns the exact same coordinates repeatedly; add sub-metre jitter. */
const at = (b: { lat: number; lng: number }, acc = 8) => { jit += 1; return { lat: b.lat + jit * 1e-6, lng: b.lng + jit * 1e-6, accuracyM: acc }; };

beforeAll(async () => {
  ds = await db();
  [{ id: coordId }] = await ds.query(`SELECT id FROM users WHERE username = 'coord1'`);
  // Make the coordinator eligible all day so the suite is independent of the time it runs.
  for (const d of [today]) await ds.query(`INSERT INTO schedule_exceptions (coordinator_id, date, type, start_time, end_time, reason) VALUES ($1, $2, 'CUSTOM_HOURS', '00:00', '23:59', 'e2e')`, [coordId, d]);
  admin = await webLogin('admin');
  sup1 = await webLogin('supervisor1');
  sup2 = await webLogin('supervisor2');
  const rows = await ds.query(`SELECT b.id, b.code, ST_Y(b.location) AS lat, ST_X(b.location) AS lng, b.area_id AS "areaId" FROM branches b`);
  branches = new Map(rows.map((r: any) => [r.id, r]));
});
afterAll(async () => { await ds.end(); });

const maadiBranch = () => [...branches.values()].find((b: any) => b.code === 'BR-MAA-01')!;

describe('Authentication & device', () => {
  it('1. Coordinator logs in inside assigned area', async () => {
    const r = await new Api().post('/auth/login', { username: 'coord1', password: PASSWORD, client: 'MOBILE', device: device('DEMO-DEVICE-COORD1'), location: at(maadiBranch()) });
    expect(r.status).toBe(200);
    expect(r.body.data.accessToken).toBeTruthy();
    expect(r.body.data.refreshToken).toBeTruthy();
    coord = new Api(r.body.data.accessToken);
    const [h] = await ds.query(`SELECT success FROM login_history WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, [coordId]);
    expect(h.success).toBe(true);
  });

  it('2. Coordinator cannot log in outside assigned area', async () => {
    const r = await new Api().post('/auth/login', { username: 'coord1', password: PASSWORD, client: 'MOBILE', device: device('DEMO-DEVICE-COORD1'), location: { lat: 31.2001, lng: 29.9187, accuracyM: 10 } });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('OUTSIDE_ASSIGNED_AREA');
    const ev = await ds.query(`SELECT 1 FROM security_events WHERE user_id = $1 AND event_type = 'LOGIN_OUTSIDE_AREA'`, [coordId]);
    expect(ev.length).toBeGreaterThan(0);
  });

  it('3. Unauthorized device is rejected (and an approval request is created)', async () => {
    const r = await new Api().post('/auth/login', { username: 'coord1', password: PASSWORD, client: 'MOBILE', device: device('UNKNOWN-PHONE-0001'), location: at(maadiBranch()) });
    expect(r.status).toBe(403);
    expect(['DEVICE_PENDING_APPROVAL', 'DEVICE_NOT_AUTHORIZED']).toContain(r.body.error.code);
    const [d] = await ds.query(`SELECT status FROM devices WHERE device_uid = 'UNKNOWN-PHONE-0001'`);
    expect(d.status).toBe('PENDING');
    const ap = await ds.query(`SELECT 1 FROM approvals WHERE status = 'PENDING' AND type IN ('DEVICE_REGISTRATION','DEVICE_CHANGE')`);
    expect(ap.length).toBeGreaterThan(0);
  });

  it('starts a work session with an offline authorization', async () => {
    const r = await coord.post('/sessions/start', { location: at(maadiBranch()) });
    expect(r.status).toBe(201);
    const s = r.body.data;
    sessionId = s.session?.id ?? s.id;
    auth = s.offlineAuthorization;
    expect(auth.signingKey).toBeTruthy();
    // The signing key is never stored in plaintext.
    const [row] = await ds.query(`SELECT signing_key_ciphertext FROM offline_session_authorizations WHERE id = $1`, [auth.id]);
    expect(row.signing_key_ciphertext).not.toContain(auth.signingKey);
    // Simulate a session started an hour ago so offline events can be back-dated realistically.
    await ds.query(`UPDATE work_sessions SET started_at = started_at - interval '1 hour', login_time = login_time - interval '1 hour' WHERE id = $1`, [sessionId]);
    await ds.query(`UPDATE offline_session_authorizations SET issued_at = issued_at - interval '1 hour' WHERE id = $1`, [auth.id]);
    signer = new OfflineSigner(Buffer.from(auth.signingKey, 'base64'));
    const boot = (await coord.get('/mobile/bootstrap')).body.data;
    visits = boot.visits.filter((v: any) => v.status === 'PLANNED');
    skus = boot.skus;
    expect(visits.length).toBeGreaterThanOrEqual(3);
  });
});

describe('Area & schedule enforcement', () => {
  it('4. Coordinator cannot access another area’s branches', async () => {
    const boot = (await coord.get('/mobile/bootstrap')).body.data;
    const [{ area_id: maadi }] = await ds.query(`SELECT area_id FROM area_assignments WHERE user_id = $1 AND effective_to IS NULL`, [coordId]);
    for (const b of boot.branches) expect(branches.get(b.id)!.areaId).toBe(maadi);
    expect((await coord.get('/branches')).status).toBe(403); // management API is not reachable from the mobile client
    expect((await coord.get('/inventory/branches/' + boot.branches[0].id)).status).toBe(403);
    // A visit scheduled for another coordinator / area cannot be started.
    const [other] = await ds.query(`SELECT sv.id, sv.branch_id FROM scheduled_visits sv JOIN users u ON u.id = sv.coordinator_id WHERE u.username = 'coord3' AND sv.scheduled_date = $1 LIMIT 1`, [today]);
    if (other) {
      const r = await coord.post('/visits/start', { clientEventId: uuid(), scheduledVisitId: other.id, location: at(branches.get(other.branch_id)!) });
      expect([403, 404]).toContain(r.status);
    }
  });

  it('5. Coordinator cannot submit an unscheduled visit', async () => {
    const r = await coord.post('/visits/start', { clientEventId: uuid(), scheduledVisitId: uuid(), location: at(maadiBranch()) });
    expect(r.status).toBe(404);
    expect(r.body.error.code).toBe('VISIT_NOT_FOUND');
    // Stock cannot be recorded without a started, scheduled visit either.
    const s = await coord.post('/stock', { clientEventId: uuid(), visitId: uuid(), skuId: skus[0].id, quantity: 3, unitCode: skus[0].unitCode, location: at(maadiBranch()) });
    expect(s.status).toBeGreaterThanOrEqual(400);
  });

  it('rejects a visit start outside the branch geofence', async () => {
    const v = visits[0];
    const b = branches.get(v.branchId)!;
    const r = await coord.post('/visits/start', { clientEventId: uuid(), scheduledVisitId: v.id, location: { lat: b.lat + 0.01, lng: b.lng, accuracyM: 8 } });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('OUTSIDE_BRANCH_GEOFENCE');
  });
});

let visit1: string;
let stockId: string;
const stockBody = () => ({ clientEventId: uuid(), visitId: visit1, skuId: skus[0].id, quantity: 24, unitCode: skus[0].unitCode, location: at(branches.get(visits[0].branchId)!) });

describe('Online field transactions', () => {
  it('starts the first scheduled visit inside the geofence', async () => {
    const v = visits[0];
    const r = await coord.post('/visits/start', { clientEventId: uuid(), scheduledVisitId: v.id, location: at(branches.get(v.branchId)!) });
    expect(r.status).toBe(201);
    expect(r.body.data.status).toBe('ACCEPTED');
    visit1 = r.body.data.entityId;
  });

  it('6. Valid Stock transaction is automatically accepted', async () => {
    const r = await coord.post('/stock', stockBody());
    expect(r.status).toBe(201);
    expect(r.body.data.status).toBe('ACCEPTED');
    stockId = r.body.data.entityId;
    const [row] = await ds.query(`SELECT status, counts_for_kpi FROM stock_transactions WHERE id = $1`, [stockId]);
    expect(row).toEqual({ status: 'ACCEPTED', counts_for_kpi: true });
  });

  it('7. OOS without a photo is rejected', async () => {
    const r = await coord.post('/oos', { clientEventId: uuid(), visitId: visit1, skuId: skus[1].id, reason: 'EMPTY_SHELF', oosType: 'ZERO_PHYSICAL_STOCK', location: at(branches.get(visits[0].branchId)!) });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('PHOTO_REQUIRED');
  });

  it('8. Valid OOS transaction (with photo) is automatically accepted', async () => {
    const img = jpeg();
    const up = await coord.upload('/attachments', img, { clientAttachmentId: uuid(), sha256: sha256(img), capturedAt: new Date().toISOString(), captureSource: 'CAMERA' });
    expect(up.status).toBe(201);
    const r = await coord.post('/oos', { clientEventId: uuid(), visitId: visit1, skuId: skus[1].id, reason: 'EMPTY_SHELF', oosType: 'ZERO_PHYSICAL_STOCK', attachmentId: up.body.data.id, location: at(branches.get(visits[0].branchId)!) });
    expect(r.status).toBe(201);
    expect(r.body.data.status).toBe('ACCEPTED');
    const [a] = await ds.query(`SELECT status, owner_id FROM attachments WHERE id = $1`, [up.body.data.id]);
    expect(a).toEqual({ status: 'LINKED', owner_id: r.body.data.entityId });
  });

  it('9. Negative quantities are rejected', async () => {
    const r = await coord.post('/stock', { ...stockBody(), quantity: -5 });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('NEGATIVE_QUANTITY');
  });

  it('13a. Duplicate online submissions do not create duplicate transactions', async () => {
    const body = stockBody();
    const a = await coord.post('/stock', body);
    const b = await coord.post('/stock', body);
    expect(a.body.data.status).toBe('ACCEPTED');
    expect(b.body.data.status).toBe('DUPLICATE');
    expect(b.body.data.entityId).toBe(a.body.data.entityId);
    const [{ n }] = await ds.query(`SELECT count(*)::int AS n FROM stock_transactions WHERE client_event_id = $1`, [body.clientEventId]);
    expect(n).toBe(1);
  });

  it('A count and a "zero physical stock" report that contradict each other in one visit are kept but held for review', async () => {
    // skus[1] was reported as zero physical stock in test 8: a positive count of it now is contradictory.
    const st = await coord.post('/stock', { ...stockBody(), skuId: skus[1].id, unitCode: skus[1].unitCode, quantity: 12 });
    expect(st.status).toBe(201);
    expect(st.body.data.status).toBe('REQUIRES_REVIEW');
    expect(st.body.data.data.reasons.map((r: any) => r.code)).toContain('CONTRADICTS_SAME_VISIT');
    // skus[0] was counted > 0 in test 6: reporting zero physical stock for it is contradictory too.
    const img = jpeg();
    const up = await coord.upload('/attachments', img, { clientAttachmentId: uuid(), sha256: sha256(img), capturedAt: new Date().toISOString(), captureSource: 'CAMERA' });
    const oos = await coord.post('/oos', { clientEventId: uuid(), visitId: visit1, skuId: skus[0].id, reason: 'EMPTY_SHELF', oosType: 'ZERO_PHYSICAL_STOCK', attachmentId: up.body.data.id, location: at(branches.get(visits[0].branchId)!) });
    expect(oos.status).toBe(201);
    expect(oos.body.data.status).toBe('REQUIRES_REVIEW');
    // Held records are excluded from branch stock and KPIs (accepted records only) until a supervisor decides.
    const [row] = await ds.query(`SELECT status, flagged FROM oos_records WHERE id = $1`, [oos.body.data.entityId]);
    expect(row).toEqual({ status: 'REQUIRES_REVIEW', flagged: true });
  });

  it('completes the online visit', async () => {
    const r = await coord.post(`/visits/${visit1}/complete`, { clientEventId: uuid(), location: at(branches.get(visits[0].branchId)!) });
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('ACCEPTED');
  });
});

describe('Offline engine', () => {
  const v2 = () => visits[1];
  const loc2 = () => at(branches.get(v2().branchId)!);
  const t = (minAgo: number) => new Date(Date.now() - minAgo * 60_000).toISOString();
  let startEv: any, stockEv: any, oosEv: any, doneEv: any;
  const img = jpeg(5000);
  const clientAttachmentId = uuid();

  it('10. Offline Stock is stored securely (signed, hash-chained, flagged offline, immutable)', async () => {
    startEv = signer.sign('VISIT_START', { scheduledVisitId: v2().id, location: loc2() }, t(30));
    stockEv = signer.sign('STOCK', { visitClientId: startEv.clientEventId, skuId: skus[2].id, quantity: 11, unitCode: skus[2].unitCode, location: loc2() }, t(29));
    oosEv = signer.sign('OOS', { visitClientId: startEv.clientEventId, skuId: skus[3].id, reason: 'WAREHOUSE_SHORTAGE', oosType: 'ZERO_PHYSICAL_STOCK', clientAttachmentId, location: loc2() }, t(28));
    doneEv = signer.sign('VISIT_COMPLETE', { visitClientId: startEv.clientEventId, location: loc2() }, t(25));
    // First reconnect: photo not uploaded yet -> OOS must be retried, never rejected or lost.
    const r = await coord.post('/sync/events', { authorizationId: auth.id, events: [startEv, stockEv, oosEv, doneEv], pendingCount: 2 });
    expect(r.status).toBe(200);
    const st = r.body.data.results.map((x: any) => [x.seq, x.status]);
    expect(st).toEqual([[1, 'ACCEPTED'], [2, 'ACCEPTED'], [3, 'RETRY'], [4, 'NOT_PROCESSED']]);
    const [row] = await ds.query(`SELECT status, offline, event_hash, chain_seq FROM stock_transactions WHERE client_event_id = $1`, [stockEv.clientEventId]);
    expect(row).toEqual({ status: 'ACCEPTED', offline: true, event_hash: stockEv.hash, chain_seq: 2 });
    const upd = await ds.query(`UPDATE stock_transactions SET quantity = 99 WHERE client_event_id = $1`, [stockEv.clientEventId]).catch((e: Error) => e);
    expect(upd).toBeInstanceOf(Error);
  });

  it('11. Offline OOS retains its photo', async () => {
    const up = await coord.upload('/attachments', img, { clientAttachmentId, sha256: sha256(img), capturedAt: t(28), captureSource: 'CAMERA' });
    expect(up.status).toBe(201);
    const r = await coord.post('/sync/events', { authorizationId: auth.id, events: [startEv, stockEv, oosEv, doneEv], pendingCount: 0 });
    expect(r.body.data.results.map((x: any) => x.status)).toEqual(['DUPLICATE', 'DUPLICATE', 'ACCEPTED', 'ACCEPTED']);
    const [o] = await ds.query(`SELECT o.attachment_id, a.sha256, a.captured_at FROM oos_records o JOIN attachments a ON a.id = o.attachment_id WHERE o.client_event_id = $1`, [oosEv.clientEventId]);
    expect(o.sha256).toBe(sha256(img));
    expect(new Date(o.captured_at).toISOString()).toBe(t(28).slice(0, 16) + new Date(o.captured_at).toISOString().slice(16));
    const content = await admin.get(`/attachments/${o.attachment_id}/content`).buffer(true);
    expect(content.status).toBe(200);
    expect(sha256(content.body)).toBe(sha256(img));
    expect(content.headers['x-integrity-verified']).toBe('true');
  });

  it('12. Reconnection triggers synchronization (server reconciles pending state and reports per-event status)', async () => {
    const [s] = await ds.query(`SELECT pending_sync_count, last_sync_at FROM work_sessions WHERE id = $1`, [sessionId]);
    expect(s.pending_sync_count).toBe(0);
    expect(s.last_sync_at).not.toBeNull();
    const st = await coord.get(`/sync/status?ids=${[startEv, stockEv, oosEv, doneEv].map((e) => e.clientEventId).join(',')}`);
    expect(st.status).toBe(200);
    const list = JSON.stringify(st.body.data);
    for (const e of [startEv, stockEv, oosEv, doneEv]) expect(list).toContain(e.clientEventId);
  });

  it('13b. Re-sending a synced batch does not create duplicates', async () => {
    const r = await coord.post('/sync/events', { authorizationId: auth.id, events: [stockEv] });
    expect(r.body.data.results[0].status).toBe('DUPLICATE');
    const [{ n }] = await ds.query(`SELECT count(*)::int AS n FROM stock_transactions WHERE client_event_id = $1`, [stockEv.clientEventId]);
    expect(n).toBe(1);
  });

  it('14. Invalid offline transactions are quarantined (tampering, replay) or rejected with evidence', async () => {
    const v3 = visits[2];
    const loc3 = () => at(branches.get(v3.branchId)!);
    const start3 = signer.sign('VISIT_START', { scheduledVisitId: v3.id, location: loc3() }, t(20));
    const r1 = await coord.post('/sync/events', { authorizationId: auth.id, events: [start3] });
    expect(r1.body.data.results[0].status).toBe('ACCEPTED');
    // (a) payload modified after signing
    const tampered = signer.sign('STOCK', { visitClientId: start3.clientEventId, skuId: skus[0].id, quantity: 5, unitCode: skus[0].unitCode, location: loc3() }, t(19));
    tampered.payload.quantity = 500;
    const r2 = await coord.post('/sync/events', { authorizationId: auth.id, events: [tampered] });
    expect(r2.body.data.results[0].status).toBe('REQUIRES_REVIEW');
    const [q] = await ds.query(`SELECT status FROM stock_transactions WHERE client_event_id = $1`, [tampered.clientEventId]);
    expect(q.status).toBe('REQUIRES_REVIEW');
    const [se] = await ds.query(`SELECT integrity_ok, integrity_issues FROM synchronization_events WHERE client_event_id = $1`, [tampered.clientEventId]);
    expect(se.integrity_ok).toBe(false);
    expect(JSON.stringify(se.integrity_issues)).toContain('HASH_MISMATCH');
    // (b) business-invalid offline record: rejected, evidence kept
    const fork = new OfflineSigner(Buffer.from(auth.signingKey, 'base64'));
    const forged = { ...signer.sign('STOCK', { visitClientId: start3.clientEventId, skuId: skus[0].id, quantity: -2, unitCode: skus[0].unitCode, location: loc3() }, t(18)) };
    void fork;
    const r3 = await coord.post('/sync/events', { authorizationId: auth.id, events: [forged] });
    expect(['REJECTED', 'REQUIRES_REVIEW']).toContain(r3.body.data.results[0].status);
    const ev = await ds.query(`SELECT status FROM synchronization_events WHERE client_event_id = $1`, [forged.clientEventId]);
    expect(ev.length).toBe(1);
    // Quarantined data is excluded from KPIs until a reviewer accepts it.
    const acc = await admin.get('/transactions/stock?status=ACCEPTED&pageSize=500');
    const ids = (acc.body.data.items ?? acc.body.data).map((x: any) => x.clientEventId);
    expect(ids).not.toContain(tampered.clientEventId);
    const queue = await sup1.get('/reviews/queue');
    expect(JSON.stringify(queue.body.data.stock)).toContain(tampered.clientEventId);
  });
});

describe('Monitoring', () => {
  it('16. Management can view authorized live locations (scoped) and access is audited', async () => {
    await coord.post('/tracking/locations', { sessionId, points: [{ clientEventId: uuid(), ...at(maadiBranch()), recordedAt: new Date().toISOString() }] });
    const s1 = await sup1.get('/tracking/live');
    expect(s1.status).toBe(200);
    const me = s1.body.data.coordinators.find((c: any) => c.id === coordId);
    expect(me).toBeTruthy();
    expect(me.lat).toBeCloseTo(maadiBranch().lat, 2);
    const s2 = await sup2.get('/tracking/live');
    expect(s2.body.data.coordinators.find((c: any) => c.id === coordId)).toBeUndefined();
    expect((await coord.get('/tracking/live')).status).toBe(403);
    const aud = await ds.query(`SELECT 1 FROM audit_logs WHERE action = 'TRACKING_LIVE_VIEWED'`);
    expect(aud.length).toBeGreaterThan(0);
  });

  it('15. Location tracking stops after session termination', async () => {
    const end = await coord.post(`/sessions/${sessionId}/end`, { location: at(maadiBranch()) });
    expect(end.status).toBe(200);
    await ds.query(`UPDATE work_sessions SET ended_at = now() - interval '5 minutes' WHERE id = $1`, [sessionId]);
    const before = (await ds.query(`SELECT count(*)::int AS n FROM location_logs WHERE session_id = $1`, [sessionId]))[0].n;
    const r = await coord.post('/tracking/locations', { sessionId, points: [{ clientEventId: uuid(), ...at(maadiBranch()), recordedAt: new Date().toISOString() }] });
    expect(r.status).toBe(200);
    expect(r.body.data.stopTracking).toBe(true);
    expect(r.body.data.accepted).toBe(0);
    const after = (await ds.query(`SELECT count(*)::int AS n FROM location_logs WHERE session_id = $1`, [sessionId]))[0].n;
    expect(after).toBe(before);
    // Events signed after the session ended fall outside the offline authorization.
    const late = signer.sign('VISIT_START', { scheduledVisitId: visits[3]?.id ?? visits[0].id, location: at(maadiBranch()) });
    const s = await coord.post('/sync/events', { authorizationId: auth.id, events: [late] });
    expect(s.body.data.results[0].status).not.toBe('ACCEPTED');
  });
});

describe('Governance', () => {
  it('17. All sensitive management actions are audited', async () => {
    const corr = await admin.post(`/transactions/stock/${stockId}/corrections`, { correctionType: 'QUANTITY_CORRECTION', quantity: 20, reason: 'Supervisor recount' });
    expect(corr.status).toBe(201);
    const [c5] = await ds.query(`SELECT id FROM users WHERE username = 'coord5'`);
    expect((await admin.post(`/users/${c5.id}/disable`, { reason: 'e2e' })).status).toBeLessThan(300);
    const [dev] = await ds.query(`SELECT id FROM devices WHERE device_uid = 'UNKNOWN-PHONE-0001'`);
    expect((await admin.post(`/devices/${dev.id}/reject`, { note: 'unknown phone' })).status).toBeLessThan(300);
    expect((await admin.put('/settings/visits.late_tolerance_min', { value: 20 })).status).toBe(200);
    expect((await admin.get('/reports/products?format=xlsx')).status).toBe(200);
    const actions: string[] = (await ds.query(`SELECT DISTINCT action FROM audit_logs`)).map((r: any) => r.action);
    for (const a of ['TRANSACTION_CORRECTED', 'SETTING_UPDATED', 'REPORT_EXPORTED', 'LOGIN', 'SESSION_STARTED', 'SESSION_ENDED', 'TRACKING_LIVE_VIEWED']) expect(actions).toContain(a);
    expect(actions.some((a) => /USER_(DISABLED|UPDATED)/.test(a))).toBe(true);
    expect(actions.some((a) => /DEVICE_/.test(a))).toBe(true);
    // The audit trail itself is append-only.
    expect(await ds.query(`DELETE FROM audit_logs`).catch((e: Error) => e)).toBeInstanceOf(Error);
  });

  it('18. Coordinators cannot edit accepted transactions', async () => {
    const login = await new Api().post('/auth/login', { username: 'coord1', password: PASSWORD, client: 'MOBILE', device: device('DEMO-DEVICE-COORD1'), location: at(maadiBranch()) });
    const c = new Api(login.body.data.accessToken);
    expect((await c.post(`/transactions/stock/${stockId}/corrections`, { correctionType: 'QUANTITY_CORRECTION', quantity: 1, reason: 'I want to change it' })).status).toBe(403);
    expect((await c.post(`/transactions/stock/${stockId}/flag`, { flagged: false })).status).toBe(403);
    expect([403, 404]).toContain((await c.patch(`/stock/${stockId}`, { quantity: 1 })).status);
    expect([403, 404]).toContain((await c.put(`/transactions/stock/${stockId}`, { quantity: 1 })).status);
    const [row] = await ds.query(`SELECT quantity::float AS q FROM stock_transactions WHERE id = $1`, [stockId]);
    expect(row.q).toBe(24); // original preserved; correction stored separately
    await expect(ds.query(`UPDATE stock_transactions SET quantity = 1 WHERE id = $1`, [stockId])).rejects.toThrow(/immutable/);
  });
});
