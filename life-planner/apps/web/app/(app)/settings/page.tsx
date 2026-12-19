'use client';
import { useEffect, useState } from 'react';
import { CURRENCIES, SEARCH_SOURCES } from '@lp/core';
import { useApp, useMutate } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { supabase } from '@/lib/supabase/client';
import { passwordProblems } from '@/lib/auth';
import { applyTheme, type ThemePref } from '@/lib/theme';
import { toast } from '@/lib/toast';
import { downloadText } from '@/lib/download';
import { Card, PageHeader, Spinner } from '@/components/ui';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERSONAL = ['tasks', 'goals', 'goal_milestones', 'habits', 'habit_logs', 'events', 'important_dates', 'trips', 'trip_items', 'trip_expenses', 'trip_packing_items', 'activities',
  'financial_accounts', 'transactions', 'budgets', 'savings_goals', 'exchange_rates', 'books', 'reading_sessions', 'journal_entries', 'mood_logs', 'learning_projects', 'learning_sessions', 'user_settings', 'profiles'];

export default function SettingsPage() {
  const { profile, settings, user } = useMe();
  const { store, status } = useApp();
  const { update } = useMutate();
  const [draft, setP] = useState<{ full_name: string; job_title: string } | null>(null);
  const p = draft ?? { full_name: profile?.full_name ?? '', job_title: profile?.job_title ?? '' };
  const [pw, setPw] = useState({ a: '', b: '', err: '' });
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const zones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [settings?.timezone ?? 'UTC'];
  useEffect(() => { void (async () => setCounts(Object.fromEntries(await Promise.all(SEARCH_SOURCES.map(async (s) => [s.entity, (await store.all(s.entity)).length] as const)))))(); }, [store]);
  if (!settings || !profile) return <Spinner />;
  const prefs = (settings.notification_prefs ?? {}) as { email?: boolean };
  const set = (patch: Record<string, unknown>) => update('user_settings', settings.id, patch);

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" />
      <Card title="Profile">
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); if (!p.full_name.trim()) return toast.error('Name is required'); await update('profiles', profile.id, { full_name: p.full_name.trim(), job_title: p.job_title.trim() || null }); toast.success('Profile saved'); }}>
          <label className="label">Full name<input className="input" value={p.full_name} maxLength={120} onChange={(e) => setP({ ...p, full_name: e.target.value })} /></label>
          <label className="label">Job title<input className="input" value={p.job_title} maxLength={120} onChange={(e) => setP({ ...p, job_title: e.target.value })} /></label>
          <label className="label">Email<input className="input" value={user.email ?? ''} disabled /></label>
          <div className="flex items-end justify-end"><button className="btn-primary">Save profile</button></div>
        </form>
      </Card>
      <Card title="Preferences">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="label">Theme<select className="input" value={settings.theme} onChange={(e) => { applyTheme(e.target.value as ThemePref); void set({ theme: e.target.value }); }}>
            {['system', 'light', 'dark'].map((t) => <option key={t} value={t}>{t[0]!.toUpperCase() + t.slice(1)}</option>)}</select></label>
          <label className="label">Base currency<select className="input" value={settings.base_currency} onChange={(e) => void set({ base_currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="label">Time zone<select className="input" value={settings.timezone} onChange={(e) => void set({ timezone: e.target.value })}>{zones.map((z) => <option key={z}>{z}</option>)}</select></label>
          <label className="label">Week starts on<select className="input" value={settings.week_start} onChange={(e) => void set({ week_start: Number(e.target.value) })}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
        </div>
        <p className="mt-2 text-xs text-muted">Base currency is used for converted totals only when you have entered an exchange rate. Amounts are never mixed across currencies automatically.</p>
      </Card>
      <Card title="Notifications">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!prefs.email} onChange={(e) => void set({ notification_prefs: { ...prefs, email: e.target.checked } })} /> Also send my notifications by email</label>
        <p className="mt-1 text-xs text-muted">In-app notifications are always on. Email copies are queued on the server and delivered once your administrator has configured an email provider (see deployment guide).</p>
      </Card>
      <Card title="Security">
        <form className="grid gap-3 sm:grid-cols-3" onSubmit={async (e) => {
          e.preventDefault();
          const probs = passwordProblems(pw.a); if (probs.length) return setPw({ ...pw, err: `Password needs ${probs.join(', ')}` });
          if (pw.a !== pw.b) return setPw({ ...pw, err: 'Passwords do not match' });
          if (!status.online) return setPw({ ...pw, err: 'You need to be online to change your password' });
          const { error } = await supabase().auth.updateUser({ password: pw.a });
          if (error) return setPw({ ...pw, err: error.message });
          setPw({ a: '', b: '', err: '' }); toast.success('Password changed');
        }}>
          <label className="label">New password<input className="input" type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value, err: '' })} /></label>
          <label className="label">Confirm<input className="input" type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value, err: '' })} /></label>
          <div className="flex items-end"><button className="btn-primary" disabled={!pw.a}>Change password</button></div>
          {pw.err && <p className="text-sm text-coral sm:col-span-3">{pw.err}</p>}
        </form>
        <button className="btn-outline mt-3" disabled={!status.online} onClick={async () => { if (status.pending) return toast.error('Sync your pending changes first'); await supabase().auth.signOut({ scope: 'global' }); }}>Sign out on all devices</button>
      </Card>
      <Card title="Your data">
        <p className="text-sm">Records stored on this device: {counts ? Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${k.replace(/_/g, ' ')} ${n}`).join(' · ') || 'none' : '…'}</p>
        <p className="mt-1 text-xs text-muted">Local data lives in this browser&apos;s IndexedDB for your account only and is deleted when you sign out. Session tokens are kept in secure cookies, never in localStorage.</p>
        <button className="btn-outline mt-3" onClick={async () => {
          const out: Record<string, unknown[]> = {};
          for (const e of PERSONAL) out[e] = (await store.all(e)).filter((r) => (r as { owner_id?: string; id: string }).owner_id === user.id || (e === 'profiles' && (r as { id: string }).id === user.id));
          downloadText(`life-planner-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ exported_at: new Date().toISOString(), user: user.email, data: out }, null, 2), 'application/json');
        }}>Export my personal data (JSON)</button>
      </Card>
    </div>
  );
}
