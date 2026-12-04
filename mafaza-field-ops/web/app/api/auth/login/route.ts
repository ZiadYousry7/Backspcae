import { NextResponse } from 'next/server';
import { BACKEND_URL, forwardHeaders, isSameOriginMutation, setAuthCookies } from '@/lib/server/backend';

export async function POST(req: Request) {
  if (!isSameOriginMutation(req)) return NextResponse.json({ success: false, error: { code: 'FORBIDDEN', message: 'Cross-site request blocked' } }, { status: 403 });
  const { username, password } = await req.json().catch(() => ({}));
  const r = await fetch(`${BACKEND_URL}/auth/login`, {
    method: 'POST', cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...forwardHeaders(req.headers) },
    body: JSON.stringify({ username, password, client: 'WEB' }),
  });
  const j = await r.json().catch(() => ({ success: false, error: { code: 'INTERNAL', message: 'Backend unavailable' } }));
  if (!r.ok) return NextResponse.json(j, { status: r.status });
  await setAuthCookies(j.data);
  return NextResponse.json({ success: true, data: { user: j.data.user, mustChangePassword: j.data.mustChangePassword } });
}
