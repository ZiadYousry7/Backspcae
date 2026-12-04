'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Badge, Button, Card, ErrorBox, Field, Input, PageHeader, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';

function AccountInner() {
  const { t, n, err } = useI18n();
  const { me } = useAuth();
  const must = useSearchParams().get('mustChange') === '1';
  const [d, setD] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const rules = [
    { ok: d.newPassword.length >= 10, k: 'pw.len' }, { ok: /[A-Z]/.test(d.newPassword) && /[a-z]/.test(d.newPassword), k: 'pw.case' },
    { ok: /\d/.test(d.newPassword), k: 'pw.digit' }, { ok: /[^A-Za-z0-9]/.test(d.newPassword), k: 'pw.symbol' },
    { ok: !!d.newPassword && !(me && d.newPassword.toLowerCase().includes(me.username.toLowerCase())), k: 'pw.user' },
    { ok: !!d.newPassword && d.newPassword !== d.currentPassword, k: 'pw.differ' },
    { ok: !!d.newPassword && d.newPassword === d.confirm, k: 'pw.match' },
  ];
  const submit = async () => {
    setBusy(true); setError(null);
    try {
      await api.post('/auth/change-password', { currentPassword: d.currentPassword, newPassword: d.newPassword });
      toast(t('saved'));
      // All sessions are revoked server-side after a password change: sign in again.
      await fetch('/api/auth/logout', { method: 'POST', headers: { 'X-Requested-With': 'mafaza-web' } });
      window.location.href = '/login';
    } catch (e) { setError(e); toast(err(e), 'err'); } finally { setBusy(false); }
  };
  return (
    <div className="max-w-xl">
      <PageHeader title={t('changePassword')} />
      {must && <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{t('pw.mustChange')}</div>}
      {me && <Card className="mb-3"><p className="text-sm"><b>{n(me, 'fullName')}</b> · {me.username}</p><div className="mt-1 flex flex-wrap gap-1">{(me.roles ?? []).map((r: string) => <Badge key={r} value="INFO" label={r} />)}</div></Card>}
      <Card>
        <ErrorBox error={error} />
        <div className="space-y-2">
          <Field label={t('currentPassword')}><Input type="password" autoComplete="current-password" value={d.currentPassword} onChange={(e) => setD({ ...d, currentPassword: e.target.value })} /></Field>
          <Field label={t('newPassword')}><Input type="password" autoComplete="new-password" value={d.newPassword} onChange={(e) => setD({ ...d, newPassword: e.target.value })} /></Field>
          <Field label={t('confirm')}><Input type="password" autoComplete="new-password" value={d.confirm} onChange={(e) => setD({ ...d, confirm: e.target.value })} /></Field>
          <ul className="text-xs">{rules.map((r) => <li key={r.k} className={r.ok ? 'text-emerald-700' : 'text-slate-500'}>{r.ok ? '✓' : '○'} {t(r.k)}</li>)}</ul>
          <Button busy={busy} disabled={!d.currentPassword || rules.some((r) => !r.ok)} onClick={submit}>{t('changePassword')}</Button>
        </div>
      </Card>
    </div>
  );
}
export default function Account() { return <Suspense><AccountInner /></Suspense>; }
