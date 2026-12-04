'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Button, Field, Input } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

function LoginForm() {
  const { t, setLang, lang } = useI18n();
  const router = useRouter();
  const next = useSearchParams().get('next');
  const [username, setU] = useState('');
  const [password, setP] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'mafaza-web' }, body: JSON.stringify({ username, password }) });
    const j = await r.json().catch(() => null);
    setBusy(false);
    if (!r.ok) { setError((lang === 'ar' && j?.error?.messageAr) || j?.error?.message || 'Error'); return; }
    const safe = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
    router.replace(j.data.mustChangePassword ? '/account?mustChange=1' : safe);
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 to-slate-100 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-lg">
        <div className="text-center">
          <div className="text-2xl font-bold text-brand-700">{t('appName')}</div>
          <div className="text-sm text-slate-500">{t('login.subtitle')}</div>
        </div>
        {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</div>}
        <Field label={t('username')}><Input autoComplete="username" required value={username} onChange={(e) => setU(e.target.value)} /></Field>
        <Field label={t('password')}><Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setP(e.target.value)} /></Field>
        <Button type="submit" className="w-full" busy={busy}>{t('signIn')}</Button>
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>{t('login.secureNote')}</span>
          <button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} className="underline">{t('language')}</button>
        </div>
      </form>
    </div>
  );
}
export default function LoginPage() { return <Suspense><LoginForm /></Suspense>; }
