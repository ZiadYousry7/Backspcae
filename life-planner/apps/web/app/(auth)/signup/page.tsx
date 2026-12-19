'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { supabase } from '@/lib/supabase/client';
import { passwordProblems, safeNext } from '@/lib/auth';

export default function SignupPage() {
  const [f, setF] = useState({ full_name: '', email: '', password: '', org_name: '', mode: 'create' as 'create' | 'join' });
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const problems = f.password ? passwordProblems(f.password) : [];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.full_name.trim()) return setError('Please enter your name.');
    if (passwordProblems(f.password).length) return setError(`Password needs ${passwordProblems(f.password).join(', ')}.`);
    setBusy(true); setError(null);
    const next = safeNext(new URLSearchParams(location.search).get('next'));
    const { error } = await supabase().auth.signUp({
      email: f.email.trim(), password: f.password,
      options: {
        emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        data: { full_name: f.full_name.trim(), ...(f.mode === 'join' ? { skip_org: true } : { org_name: f.org_name.trim() || undefined }) },
      },
    });
    setBusy(false);
    if (error) return setError(error.message);
    setDone(true);
  };

  if (done) return (
    <div className="space-y-3 text-sm">
      <h1 className="h2">Check your email</h1>
      <p>We sent a verification link to <b>{f.email}</b>. Open it on this device to activate your account.</p>
      <Link href="/login" className="btn-outline w-full">Back to sign in</Link>
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-4">
      <h1 className="h2">Create your account</h1>
      <div><label className="label" htmlFor="name">Full name</label>
        <input id="name" className="input" autoComplete="name" required value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></div>
      <div><label className="label" htmlFor="email">Email</label>
        <input id="email" className="input" type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
      <div><label className="label" htmlFor="pw">Password</label>
        <input id="pw" className="input" type="password" autoComplete="new-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <p className="mt-1 text-xs text-muted">{problems.length ? `Needs ${problems.join(', ')}` : f.password ? 'Strong enough ✓' : '8+ characters with upper, lower case and a digit'}</p></div>
      <fieldset className="space-y-2">
        <legend className="label">Work workspace</legend>
        <label className="flex items-center gap-2 text-sm"><input type="radio" checked={f.mode === 'create'} onChange={() => setF({ ...f, mode: 'create' })} /> Create my organization (I am the owner)</label>
        {f.mode === 'create' && <input className="input" placeholder="Organization name (optional)" value={f.org_name} onChange={(e) => setF({ ...f, org_name: e.target.value })} />}
        <label className="flex items-center gap-2 text-sm"><input type="radio" checked={f.mode === 'join'} onChange={() => setF({ ...f, mode: 'join' })} /> I was invited to an existing organization</label>
      </fieldset>
      {error && <p className="rounded-xl bg-coral-soft p-2 text-sm" role="alert">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
      <p className="text-center text-sm">Already registered? <Link href="/login" className="text-blue">Sign in</Link></p>
    </form>
  );
}
