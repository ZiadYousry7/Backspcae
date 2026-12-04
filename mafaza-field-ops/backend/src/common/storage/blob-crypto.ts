import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

const MAGIC = Buffer.from('MFE1');

/**
 * Encryption at rest for locally stored files (OOS photos): AES-256-GCM with DATA_ENCRYPTION_KEY.
 * The storage key is bound as associated data, so a file cannot be swapped for another one.
 * Format: "MFE1" | iv(12) | tag(16) | ciphertext.  (The S3 driver uses server-side encryption instead.)
 */
export function sealBlob(key: Buffer, storageKey: string, body: Buffer): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(storageKey));
  const enc = Buffer.concat([c.update(body), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), enc]);
}

/** Decrypts and authenticates; throws on any tampering. Files written before encryption was enabled are returned as-is. */
export function openBlob(key: Buffer, storageKey: string, data: Buffer): Buffer {
  if (!data.subarray(0, 4).equals(MAGIC)) return data;
  const d = createDecipheriv('aes-256-gcm', key, data.subarray(4, 16));
  d.setAAD(Buffer.from(storageKey));
  d.setAuthTag(data.subarray(16, 32));
  return Buffer.concat([d.update(data.subarray(32)), d.final()]);
}
