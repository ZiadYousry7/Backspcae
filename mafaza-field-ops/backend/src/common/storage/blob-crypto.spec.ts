import { randomBytes } from 'crypto';
import { openBlob, sealBlob } from './blob-crypto';

describe('photo encryption at rest', () => {
  const key = randomBytes(32);
  const photo = Buffer.from('\x89PNG fake photo bytes with shelf');

  it('round-trips and never contains the plaintext', () => {
    const sealed = sealBlob(key, 'oos/a.jpg', photo);
    expect(sealed.subarray(0, 4).toString()).toBe('MFE1');
    expect(sealed.includes(photo)).toBe(false);
    expect(openBlob(key, 'oos/a.jpg', sealed)).toEqual(photo);
  });

  it('uses a fresh IV each time', () => {
    expect(sealBlob(key, 'k', photo).equals(sealBlob(key, 'k', photo))).toBe(false);
  });

  it('rejects tampered content, a swapped file, or the wrong key', () => {
    const sealed = sealBlob(key, 'oos/a.jpg', photo);
    const bad = Buffer.from(sealed); bad[bad.length - 1] ^= 1;
    expect(() => openBlob(key, 'oos/a.jpg', bad)).toThrow();
    expect(() => openBlob(key, 'oos/b.jpg', sealed)).toThrow();
    expect(() => openBlob(randomBytes(32), 'oos/a.jpg', sealed)).toThrow();
  });

  it('returns legacy unencrypted files unchanged', () => {
    expect(openBlob(key, 'x', photo)).toEqual(photo);
  });
});
