import * as argon2 from 'argon2';

/** Argon2id with OWASP-recommended parameters (19 MiB, t=2, p=1). */
export const hashPassword = (plain: string) => argon2.hash(plain, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const verifyPassword = (hash: string, plain: string) => argon2.verify(hash, plain).catch(() => false);

/** Password policy: >= 10 chars with upper-case, lower-case, digit and symbol; must not contain the username. */
export function passwordPolicyErrors(p: string, username?: string): string[] {
  const e: string[] = [];
  if (p.length < 10) e.push('min length 10');
  if (!/[A-Z]/.test(p)) e.push('must contain an upper-case letter');
  if (!/[a-z]/.test(p)) e.push('must contain a lower-case letter');
  if (!/\d/.test(p)) e.push('must contain a digit');
  if (!/[^A-Za-z0-9]/.test(p)) e.push('must contain a symbol');
  if (username && username.length >= 3 && p.toLowerCase().includes(username.toLowerCase())) e.push('must not contain the username');
  return e;
}
