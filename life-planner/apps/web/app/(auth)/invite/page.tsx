'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';

export default function InvitePage() {
  const [state, setState] = useState<'checking' | 'signin' | 'accepting' | 'done' | 'error'>('checking');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const token = new URLSearchParams(location.search).get('token');
    void supabase().auth.getSession().then(async ({ data }) => {
      if (!token) { setState('error'); setMsg('This invitation link is incomplete.'); return; }
      if (!data.session) { setState('signin'); return; }
      setState('accepting');
      const { error } = await supabase().rpc('accept_invitation', { p_token: token });
      if (error) { setState('error'); setMsg(error.message); } else setState('done');
    });
  }, []);
  const here = typeof window === 'undefined' ? '/invite' : location.pathname + location.search;
  return (
    <div className="space-y-3 text-sm">
      <h1 className="h2">Organization invitation</h1>
      {state === 'checking' || state === 'accepting' ? <p>Checking invitation…</p> : null}
      {state === 'signin' && <><p>Sign in (or create an account with the invited email) to accept.</p>
        <Link className="btn-primary w-full" href={`/login?next=${encodeURIComponent(here)}`}>Sign in</Link>
        <Link className="btn-outline w-full" href={`/signup?next=${encodeURIComponent(here)}`}>Create account</Link></>}
      {state === 'done' && <><p>You joined the organization. Work items shared with you will appear after the next sync.</p><Link className="btn-primary w-full" href="/">Open Life Planner</Link></>}
      {state === 'error' && <p className="rounded-xl bg-coral-soft p-2" role="alert">{msg}</p>}
    </div>
  );
}
