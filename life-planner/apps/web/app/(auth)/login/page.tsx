'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { supabase } from '@/lib/supabase/client';
import { safeNext } from '@/lib/auth';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setError(/confirm/i.test(error.message) ? 'Please verify your email first — check your inbox for the confirmation link.' : error.message);
      return;
    }
    window.location.assign(safeNext(new URLSearchParams(location.search).get('next')));
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <h1 className="h2">Sign in</h1>
      <div><label className="label" htmlFor="email">Email</label>
        <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div><label className="label" htmlFor="password">Password</label>
        <input id="password" className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
      {error && <p className="rounded-xl bg-coral-soft p-2 text-sm" role="alert">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <div className="flex justify-between text-sm">
        <Link href="/forgot" className="text-blue">Forgot password?</Link>
        <Link href="/signup" className="text-blue">Create account</Link>
      </div>
    </form>
  );
}
