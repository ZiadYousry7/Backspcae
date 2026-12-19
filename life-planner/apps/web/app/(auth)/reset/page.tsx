'use client';
import { useState, type FormEvent } from 'react';
import { supabase } from '@/lib/supabase/client';
import { passwordProblems } from '@/lib/auth';

export default function ResetPage() {
  const [pw, setPw] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const p = passwordProblems(pw);
    if (p.length) return setError(`Password needs ${p.join(', ')}.`);
    const { error } = await supabase().auth.updateUser({ password: pw });
    if (error) return setError(error.message);
    window.location.assign('/');
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <h1 className="h2">Choose a new password</h1>
      <input className="input" type="password" autoComplete="new-password" aria-label="New password" value={pw} onChange={(e) => setPw(e.target.value)} />
      {error && <p className="rounded-xl bg-coral-soft p-2 text-sm" role="alert">{error}</p>}
      <button className="btn-primary w-full">Update password</button>
    </form>
  );
}
