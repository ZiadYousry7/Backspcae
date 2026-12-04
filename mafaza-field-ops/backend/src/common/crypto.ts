import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';

export const sha256Hex = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
export const hmacHex = (key: Buffer | string, data: string) => createHmac('sha256', key).update(data).digest('hex');

export function safeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

/** AES-256-GCM encryption for secrets stored at rest (e.g. per-session signing keys). */
export function encryptSecret(plain: Buffer, key: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(plain), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
}

export function decryptSecret(payload: string, key: Buffer): Buffer {
  const [iv, tag, enc] = payload.split('.').map((s) => Buffer.from(s, 'base64'));
  const d = createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]);
}

/**
 * Canonical JSON: keys sorted recursively, no whitespace. Must match the mobile implementation
 * (mobile/lib/core/integrity/canonical_json.dart) byte-for-byte.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj).filter((k) => obj[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 'null';
    return JSON.stringify(value);
  }
  return JSON.stringify(value);
}

/** Hash-chain link: sha256(prevHash | seq | clientEventId | type | eventAt | canonical(payload)). */
export function computeEventHash(e: { prevHash: string; seq: number; clientEventId: string; type: string; eventAt: string; payload: unknown }): string {
  return sha256Hex(`${e.prevHash}|${e.seq}|${e.clientEventId}|${e.type}|${e.eventAt}|${canonicalJson(e.payload)}`);
}
