/** Generates the shared canonical-JSON / event-chain test vectors used by the Flutter app (mobile/test/fixtures). */
import { canonicalJson, computeEventHash } from '../src/common/crypto';
import { createHmac } from 'crypto';
const cases: unknown[] = [
  { skuId: 's1', quantity: 5, unitCode: 'PCS' },
  { b: [1, 2.5, -0.1, 1e21, 1.5e-7, 0], a: null, c: true, d: 'سكر "مفازة"\n\t\u0001/\\', nested: { z: 1, Z: 2, _: 3, aa: [] } },
  { quantity: 12.75, location: { lat: 30.0566, lng: 31.3302, accuracyM: 8.4, isMocked: false } },
];
const out = cases.map((c) => ({ input: c, canonical: canonicalJson(c) }));
const key = Buffer.alloc(32, 7);
const ev = { prevHash: 'GENESIS', seq: 1, clientEventId: 'evt-00000001', type: 'STOCK', eventAt: '2026-12-04T10:00:00.000Z', payload: { skuId: 's1', quantity: 5, unitCode: 'PCS' } };
const hash = computeEventHash(ev);
console.log(JSON.stringify({ cases: out, chain: { ...ev, hash, keyB64: key.toString('base64'), signature: createHmac('sha256', key).update(hash).digest('hex') } }, null, 1));
