import * as crypto from 'crypto';
import { Client } from 'pg';
import request from 'supertest';
import { canonicalJson } from '../src/common/crypto';
import { TEST_ENV } from './env';

export const PASSWORD = 'Mafaza@2026';
export const uuid = () => crypto.randomUUID();
export const sha256 = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex');
const base = new URL(TEST_ENV.API_URL);

/** Direct database access for assertions (and for simulating time where the scenario needs it). */
export async function db() {
  const c = new Client({ connectionString: TEST_ENV.DATABASE_URL });
  await c.connect();
  return { query: async (sql: string, p: unknown[] = []) => (await c.query(sql, p)).rows as any[], end: () => c.end() };
}
export type Db = Awaited<ReturnType<typeof db>>;

export class Api {
  constructor(public token?: string) {}
  private r() { return request(base.origin); }
  private h(r: request.Test) { return this.token ? r.set('Authorization', `Bearer ${this.token}`) : r; }
  private p(x: string) { return `${base.pathname}${x}`; }
  get(p: string) { return this.h(this.r().get(this.p(p))); }
  post(p: string, body?: object) { return this.h(this.r().post(this.p(p))).send(body ?? {}); }
  put(p: string, body?: object) { return this.h(this.r().put(this.p(p))).send(body ?? {}); }
  patch(p: string, body?: object) { return this.h(this.r().patch(this.p(p))).send(body ?? {}); }
  upload(p: string, file: Buffer, fields: Record<string, string>, filename = 'photo.jpg', contentType = 'image/jpeg') {
    let r = this.h(this.r().post(this.p(p))).attach('file', file, { filename, contentType });
    for (const [k, v] of Object.entries(fields)) r = r.field(k, v);
    return r;
  }
}

export const device = (uid: string) => ({ deviceUid: uid, platform: 'android', model: 'Test Device', osVersion: '14', appVersion: '1.0.0' });

export async function webLogin(username: string) {
  const r = await new Api().post('/auth/login', { username, password: PASSWORD, client: 'WEB' });
  if (r.status !== 200) throw new Error(`web login ${username}: ${r.status} ${JSON.stringify(r.body)}`);
  return new Api(r.body.data.accessToken);
}

/** A small but structurally valid JPEG (SOI ... EOI). */
export function jpeg(size = 3000) {
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]), crypto.randomBytes(size), Buffer.from([0xff, 0xd9])]);
}

/** Mirrors the mobile app's offline signer (mobile/lib/core/integrity). */
export class OfflineSigner {
  private prev = 'GENESIS';
  private seq = 0;
  constructor(private key: Buffer) {}
  sign(type: string, payload: Record<string, unknown>, eventAt = new Date().toISOString(), clientEventId = uuid()) {
    this.seq += 1;
    const hash = sha256(`${this.prev}|${this.seq}|${clientEventId}|${type}|${eventAt}|${canonicalJson(payload)}`);
    const signature = crypto.createHmac('sha256', this.key).update(hash).digest('hex');
    const e = { clientEventId, seq: this.seq, type, eventAt, prevHash: this.prev, hash, signature, payload };
    this.prev = hash;
    return e;
  }
}
