import 'server-only';
import { cookies } from 'next/headers';

export const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000/api/v1';
export const ACCESS_COOKIE = 'mfo_at';
export const REFRESH_COOKIE = 'mfo_rt';
const secure = process.env.COOKIE_SECURE === 'true';

/** Tokens live only in httpOnly, SameSite=Strict cookies: browser JavaScript can never read them. */
export async function setAuthCookies(t: { accessToken: string; refreshToken: string; expiresIn: number }) {
  const jar = await cookies();
  const base = { httpOnly: true, secure, sameSite: 'strict' as const };
  jar.set(ACCESS_COOKIE, t.accessToken, { ...base, path: '/', maxAge: t.expiresIn });
  jar.set(REFRESH_COOKIE, t.refreshToken, { ...base, path: '/api', maxAge: 14 * 86400 });
}

export async function clearAuthCookies() {
  const jar = await cookies();
  jar.set(ACCESS_COOKIE, '', { path: '/', maxAge: 0 });
  jar.set(REFRESH_COOKIE, '', { path: '/api', maxAge: 0 });
}

let inflight: Promise<string | null> | null = null;
/** Rotates the refresh token (single-flight per server instance). Returns the new access token or null. */
export async function refreshTokens(): Promise<string | null> {
  const jar = await cookies();
  const rt = jar.get(REFRESH_COOKIE)?.value;
  if (!rt) return null;
  inflight ??= (async () => {
    const r = await fetch(`${BACKEND_URL}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: rt }), cache: 'no-store' });
    if (!r.ok) { await clearAuthCookies(); return null; }
    const j = await r.json();
    await setAuthCookies(j.data);
    return j.data.accessToken as string;
  })().finally(() => { inflight = null; });
  return inflight;
}

export function forwardHeaders(h: Headers) {
  const out: Record<string, string> = {};
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? h.get('x-real-ip');
  if (ip) out['X-Forwarded-For'] = ip;
  const ua = h.get('user-agent');
  if (ua) out['User-Agent'] = ua;
  return out;
}

/** CSRF defence in depth (cookies are already SameSite=Strict): state-changing calls must be same-origin XHR. */
export function isSameOriginMutation(req: Request) {
  if (['GET', 'HEAD'].includes(req.method)) return true;
  if (req.headers.get('x-requested-with') !== 'mafaza-web') return false;
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.get('host'); } catch { return false; }
}
