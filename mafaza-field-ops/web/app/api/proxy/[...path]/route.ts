import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ACCESS_COOKIE, BACKEND_URL, forwardHeaders, isSameOriginMutation, refreshTokens } from '@/lib/server/backend';

/**
 * Backend-for-frontend proxy: attaches the access token from the httpOnly cookie, transparently rotates it on
 * expiry, and streams responses (JSON, Excel/PDF exports, photos). Only /api/v1 paths of the backend are reachable.
 */
async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  if (!isSameOriginMutation(req)) return NextResponse.json({ success: false, error: { code: 'FORBIDDEN', message: 'Cross-site request blocked' } }, { status: 403 });
  const { path } = await ctx.params;
  if (path.some((s) => s === '..' || s.includes('\\'))) return NextResponse.json({ success: false }, { status: 400 });
  if (path[0] === 'auth' && path[1] !== 'me' && path[1] !== 'change-password') return NextResponse.json({ success: false }, { status: 404 });
  const url = `${BACKEND_URL}/${path.map(encodeURIComponent).join('/')}${new URL(req.url).search}`;
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.from(await req.arrayBuffer());
  const send = (token?: string) => fetch(url, {
    method: req.method, cache: 'no-store', body,
    headers: {
      ...forwardHeaders(req.headers),
      ...(req.headers.get('content-type') ? { 'Content-Type': req.headers.get('content-type')! } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const jar = await cookies();
  let token = jar.get(ACCESS_COOKIE)?.value;
  if (!token) token = (await refreshTokens()) ?? undefined;
  let r = await send(token);
  if (r.status === 401) {
    const fresh = await refreshTokens();
    if (fresh) r = await send(fresh);
  }
  const headers = new Headers();
  for (const h of ['content-type', 'content-disposition', 'x-content-sha256', 'x-integrity-verified', 'cache-control']) {
    const v = r.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new Response(r.body, { status: r.status, headers });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
