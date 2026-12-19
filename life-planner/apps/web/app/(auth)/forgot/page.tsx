'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { supabase } from '@/lib/supabase/client';

export default function ForgotPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const { error } = await supabase().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/auth/callback?next=/reset` });
    if (error) setError(error.message); else setSent(true);
  };
  return sent ? (
    <div className="space-y-3 text-sm"><h1 className="h2">Check your email</h1>
      <p>If an account exists for <b>{email}</b>, a reset link is on its way.</p><Link href="/login" className="btn-outline w-full">Back to sign in</Link></div>
  ) : (
    <form onSubmit={submit} className="space-y-4">
      <h1 className="h2">Reset password</h1>
      <div><label className="label" htmlFor="email">Email</label>
        <input id="email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      {error && <p className="rounded-xl bg-coral-soft p-2 text-sm" role="alert">{error}</p>}
      <button className="btn-primary w-full">Send reset link</button>
      <Link href="/login" className="block text-center text-sm text-blue">Back to sign in</Link>
    </form>
  );
}
