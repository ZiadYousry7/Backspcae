import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ACCESS_COOKIE, BACKEND_URL, clearAuthCookies, forwardHeaders, isSameOriginMutation } from '@/lib/server/backend';

export async function POST(req: Request) {
  if (!isSameOriginMutation(req)) return NextResponse.json({ success: false }, { status: 403 });
  const jar = await cookies();
  const at = jar.get(ACCESS_COOKIE)?.value;
  if (at) await fetch(`${BACKEND_URL}/auth/logout`, { method: 'POST', cache: 'no-store', headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json', ...forwardHeaders(req.headers) } }).catch(() => undefined);
  await clearAuthCookies();
  return NextResponse.json({ success: true });
}
