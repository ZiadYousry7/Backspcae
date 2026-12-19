import { NextResponse, type NextRequest } from 'next/server';

// Optimistic check only (no network): the app is offline-first, data access is enforced by
// Supabase RLS, and the client AuthGate re-validates the session. See docs/SYSTEM_ARCHITECTURE.md.
const PUBLIC = ['/login', '/signup', '/forgot', '/reset', '/auth', '/invite', '/offline'];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p + '/'))) return NextResponse.next();
  const hasSession = request.cookies.getAll().some((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name));
  if (!hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|sw.js|manifest.webmanifest|.*\\.(?:png|svg|jpg|jpeg|webp|ico|txt)$).*)'],
};
