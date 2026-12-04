import * as argon2 from 'argon2';

/** Argon2id with OWASP-recommended parameters (19 MiB, t=2, p=1). */
export const hashPassword = (plain: string) => argon2.hash(plain, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const verifyPassword = (hash: string, plain: string) => argon2.verify(hash, plain).catch(() => false);

/** Basic password policy: length >= 10 with letters and digits. */
export function passwordPolicyErrors(p: string): string[] {
  const e: string[] = [];
  if (p.length < 10) e.push('min length 10');
  if (!/[A-Za-z]/.test(p)) e.push('must contain a letter');
  if (!/\d/.test(p)) e.push('must contain a digit');
  return e;
}
