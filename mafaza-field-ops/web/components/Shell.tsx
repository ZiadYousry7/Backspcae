'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Toaster } from './ui';

interface Item { href: string; key: string; perm?: string; icon: string }
const NAV: { sec: string; items: Item[] }[] = [
  { sec: 'sec.operations', items: [
    { href: '/dashboard', key: 'nav.dashboard', perm: 'reports.view', icon: '▦' },
    { href: '/live', key: 'nav.live', perm: 'tracking.view', icon: '◉' },
    { href: '/history', key: 'nav.history', perm: 'tracking.history', icon: '↺' },
    { href: '/visits', key: 'nav.visits', perm: 'visits.view', icon: '🗓' },
    { href: '/sessions', key: 'nav.sessions', perm: 'tracking.view', icon: '⏱' },
    { href: '/alerts', key: 'nav.alerts', perm: 'alerts.view', icon: '⚑' },
  ] },
  { sec: 'sec.data', items: [
    { href: '/stock', key: 'nav.stock', perm: 'stock.view', icon: '▤' },
    { href: '/oos', key: 'nav.oos', perm: 'oos.view', icon: '⊘' },
    { href: '/inventory', key: 'nav.inventory', perm: 'stock.view', icon: '▥' },
    { href: '/reviews', key: 'nav.reviews', perm: 'reviews.manage', icon: '✓' },
    { href: '/reports', key: 'nav.reports', perm: 'reports.view', icon: '⎙' },
  ] },
  { sec: 'sec.master', items: [
    { href: '/users', key: 'nav.users', perm: 'users.view', icon: '👤' },
    { href: '/areas', key: 'nav.areas', perm: 'areas.view', icon: '⬡' },
    { href: '/branches', key: 'nav.branches', perm: 'branches.view', icon: '🏬' },
    { href: '/products', key: 'nav.products', perm: 'products.view', icon: '▣' },
    { href: '/schedules', key: 'nav.schedules', perm: 'schedules.view', icon: '⌚' },
  ] },
  { sec: 'sec.admin', items: [
    { href: '/devices', key: 'nav.devices', perm: 'devices.manage', icon: '📱' },
    { href: '/roles', key: 'nav.roles', perm: 'roles.manage', icon: '⚿' },
    { href: '/settings', key: 'nav.settings', perm: 'settings.manage', icon: '⚙' },
    { href: '/audit', key: 'nav.audit', perm: 'audit.view', icon: '☰' },
  ] },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const { me, loading, can, logout } = useAuth();
  const { t, n, setLang, lang } = useI18n();
  const path = usePathname();
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => { if (!loading && !me) router.replace(`/login?next=${encodeURIComponent(path)}`); }, [loading, me, path, router]);
  useEffect(() => {
    if (!me) return;
    const tick = () => api.get<{ unread: number }>('/notifications/unread-count').then((r) => setUnread(r.unread)).catch(() => undefined);
    tick();
    const h = setInterval(tick, 30_000);
    return () => clearInterval(h);
  }, [me]);
  useEffect(() => setOpen(false), [path]);

  if (loading || !me) return <div className="flex h-screen items-center justify-center text-slate-500">{t('loading')}</div>;
  return (
    <div className="flex min-h-screen">
      <aside className={`${open ? 'block' : 'hidden'} fixed inset-y-0 start-0 z-[900] w-64 overflow-y-auto border-e border-slate-200 bg-white lg:sticky lg:top-0 lg:block lg:h-screen`}>
        <div className="border-b px-4 py-4">
          <div className="text-base font-bold text-brand-700">{t('appName')}</div>
          <div className="text-xs text-slate-500">{me.roles.map((r) => t(`st.${r}`) === `st.${r}` ? r : t(`st.${r}`)).join(' · ')}</div>
        </div>
        <nav className="space-y-4 p-3">
          {NAV.map((s) => {
            const items = s.items.filter((i) => !i.perm || can(i.perm));
            if (!items.length) return null;
            return (
              <div key={s.sec}>
                <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t(s.sec)}</div>
                {items.map((i) => {
                  const active = path === i.href || path.startsWith(i.href + '/');
                  return <Link key={i.href} href={i.href} className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm ${active ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-700 hover:bg-slate-100'}`}><span className="w-5 text-center" aria-hidden>{i.icon}</span>{t(i.key)}</Link>;
                })}
              </div>
            );
          })}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-[800] flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur">
          <button className="lg:hidden" onClick={() => setOpen(!open)} aria-label="menu">☰</button>
          <div className="flex-1" />
          <Link href="/notifications" className="relative rounded-md px-2 py-1 hover:bg-slate-100" aria-label={t('nav.notifications')}>
            🔔{unread > 0 && <span className="num absolute -top-1 -end-1 rounded-full bg-red-600 px-1.5 text-[10px] text-white">{unread > 99 ? '99+' : unread}</span>}
          </Link>
          <button onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} className="rounded-md border px-2 py-1 text-xs hover:bg-slate-50">{t('language')}</button>
          <Link href="/account" className="text-sm font-medium hover:underline">{n(me, 'fullName')}</Link>
          <button onClick={logout} className="rounded-md px-2 py-1 text-sm text-slate-600 hover:bg-slate-100">{t('logout')}</button>
        </header>
        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
      <Toaster />
    </div>
  );
}
