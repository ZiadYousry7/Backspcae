import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { serverSupabase } from '@/lib/supabase/server';
import { safeNext } from '@/lib/auth';

/** Email verification / password recovery / magic link landing (PKCE code or token hash). */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNext(url.searchParams.get('next'));
  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;
  const sb = await serverSupabase();
  const { error } = code
    ? await sb.auth.exchangeCodeForSession(code)
    : tokenHash && type ? await sb.auth.verifyOtp({ token_hash: tokenHash, type }) : { error: new Error('Missing code') };
  const dest = url.clone();
  dest.search = '';
  if (error) { dest.pathname = '/login'; dest.searchParams.set('error', error.message); }
  else { dest.pathname = next.split('?')[0] ?? '/'; const q = next.split('?')[1]; if (q) dest.search = '?' + q; }
  return NextResponse.redirect(dest);
}
