import { canonicalJson, computeEventHash, decryptSecret, encryptSecret, hmacHex, safeEqualHex, sha256Hex } from './crypto';
import { addDays, endOfLocalDayUtc, localDate, localToUtc, startOfLocalDayUtc } from './time';

describe('canonical JSON (must match mobile/lib/core/integrity/canonical_json.dart)', () => {
  it('sorts keys recursively and drops undefined', () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { y: 1, x: 2 }], c: 'x' }, u: undefined })).toBe('{"a":{"c":"x","d":[3,{"x":2,"y":1}]},"b":1}');
  });
  it('null / booleans / unicode', () => expect(canonicalJson({ n: null, t: true, s: 'مفازة' })).toBe('{"n":null,"s":"مفازة","t":true}'));
  it('known vector', () => {
    // Shared test vector with the Flutter app's unit tests.
    const h = computeEventHash({ prevHash: 'GENESIS', seq: 1, clientEventId: 'evt-00000001', type: 'STOCK', eventAt: '2026-12-04T10:00:00.000Z', payload: { skuId: 's1', quantity: 5, unitCode: 'PCS' } });
    expect(h).toBe(sha256Hex('GENESIS|1|evt-00000001|STOCK|2026-12-04T10:00:00.000Z|{"quantity":5,"skuId":"s1","unitCode":"PCS"}'));
  });
});

describe('hash chain & signatures', () => {
  it('any payload change changes the hash', () => {
    const e = { prevHash: 'GENESIS', seq: 1, clientEventId: 'evt-1', type: 'STOCK', eventAt: '2026-12-04T10:00:00.000Z', payload: { quantity: 5 } };
    expect(computeEventHash(e)).not.toBe(computeEventHash({ ...e, payload: { quantity: 6 } }));
    expect(computeEventHash(e)).not.toBe(computeEventHash({ ...e, seq: 2 }));
  });
  it('HMAC verification with constant-time compare', () => {
    const key = Buffer.alloc(32, 7);
    const sig = hmacHex(key, 'abc');
    expect(safeEqualHex(sig, hmacHex(key, 'abc'))).toBe(true);
    expect(safeEqualHex(sig, hmacHex(Buffer.alloc(32, 8), 'abc'))).toBe(false);
    expect(safeEqualHex(sig, 'zz')).toBe(false);
  });
  it('AES-GCM secret encryption round-trips and detects tampering', () => {
    const master = Buffer.alloc(32, 1);
    const secret = Buffer.from('super-secret-signing-key-32bytes!');
    const ct = encryptSecret(secret, master);
    expect(ct).not.toContain(secret.toString('base64'));
    expect(decryptSecret(ct, master).equals(secret)).toBe(true);
    const [iv, tag, enc] = ct.split('.');
    const flipped = Buffer.from(enc, 'base64'); flipped[0] ^= 0xff;
    const bad = [iv, tag, flipped.toString('base64')].join('.');
    expect(() => decryptSecret(bad, master)).toThrow();
  });
});

describe('business time (Africa/Cairo, stored as UTC)', () => {
  it('local date differs from UTC date around midnight', () => expect(localDate(new Date('2026-12-04T22:30:00Z'))).toBe('2026-12-05'));
  it('local day bounds in UTC', () => {
    expect(startOfLocalDayUtc('2026-12-05').toISOString()).toBe('2026-12-04T22:00:00.000Z');
    expect(endOfLocalDayUtc('2026-12-05').toISOString()).toBe('2026-12-05T21:59:59.999Z');
  });
  it('handles summer time (UTC+3 in July)', () => expect(localToUtc('2026-07-15', '09:00').toISOString()).toBe('2026-07-15T06:00:00.000Z'));
  it('addDays across month end', () => expect(addDays('2026-12-31', 1)).toBe('2027-01-01'));
});
