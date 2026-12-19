'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Bell, LogOut, Menu, Monitor, Moon, Search, Sun, X } from 'lucide-react';
import type { NotificationRow } from '@lp/core';
import { APP_ROUTES, MOBILE_TABS, NAV } from '@/lib/nav';
import { useApp, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { applyTheme, currentTheme, type ThemePref } from '@/lib/theme';
import { SyncPill } from './sync-pill';
import { Modal, cx } from './ui';

function useActive() {
  const path = usePathname();
  return (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(href + '/'));
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const isActive = useActive();
  const { org, role } = useMe();
  return (
    <nav className="space-y-4" aria-label="Main">
      {NAV.map((s) => {
        const items = s.items.filter((i) => (!i.requiresOrg || org) && (!i.adminOnly || role === 'owner' || role === 'manager'));
        if (!items.length) return null;
        return (
          <div key={s.title}>
            <div className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{s.title}</div>
            {items.map((i) => (
              <Link key={i.href} href={i.href} onClick={onNavigate}
                className={cx('flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-sm', isActive(i.href) ? 'bg-primary font-medium text-on-primary' : 'text-text hover:bg-surface-2')}>
                <i.icon size={16} /> {i.label}
              </Link>
            ))}
          </div>
        );
      })}
    </nav>
  );
}

function ThemeToggle() {
  const { settings } = useMe();
  const { engine } = useApp();
  const [local, setT] = useState<ThemePref | null>(null);
  // the synced preference (from any device) wins until the user toggles here
  const t: ThemePref = local ?? (settings?.theme as ThemePref | undefined) ?? 'system';
  useEffect(() => { if (!local && settings?.theme && settings.theme !== currentTheme()) applyTheme(settings.theme as ThemePref); }, [local, settings?.theme]);
  const next: ThemePref = t === 'light' ? 'dark' : t === 'dark' ? 'system' : 'light';
  const Icon = t === 'light' ? Sun : t === 'dark' ? Moon : Monitor;
  return (
    <button className="btn-ghost h-8 w-8 p-0" aria-label={`Theme: ${t}. Switch to ${next}`} title={`Theme: ${t}`}
      onClick={() => { applyTheme(next); setT(next); if (settings) void engine.update('user_settings', settings.id, { theme: next }); }}>
      <Icon size={16} />
    </button>
  );
}

function Bellbutton() {
  const rows = useRows<NotificationRow>('notifications');
  const unread = (rows ?? []).filter((n) => !n.read_at).length;
  return (
    <Link href="/notifications" className="btn-ghost relative h-8 w-8 p-0" aria-label={`Notifications (${unread} unread)`}>
      <Bell size={16} />
      {unread > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-coral px-1 text-center text-[10px] font-semibold leading-4 text-white">{unread > 99 ? '99+' : unread}</span>}
    </Link>
  );
}

function UserMenu() {
  const { signOut } = useApp();
  const { profile, user, memberships, orgs, org, setOrg } = useMe();
  const [blocked, setBlocked] = useState(0);
  return (
    <div className="flex items-center gap-2">
      {memberships.length > 1 && (
        <select className="input h-8 w-40 py-0 text-xs" aria-label="Organization" value={org?.id ?? ''} onChange={(e) => void setOrg(e.target.value)}>
          {memberships.map((m) => <option key={m.org_id} value={m.org_id}>{orgs.find((o) => o.id === m.org_id)?.name ?? 'Organization'}</option>)}
        </select>
      )}
      <span className="hidden max-w-40 truncate text-sm lg:inline" title={user.email ?? ''}>{profile?.full_name || user.email}</span>
      <button className="btn-ghost h-8 w-8 p-0" aria-label="Sign out" onClick={async () => { const r = await signOut(); if (r?.blocked) setBlocked(r.blocked); }}><LogOut size={16} /></button>
      <Modal open={blocked > 0} onClose={() => setBlocked(0)} title="Unsynced changes"
        footer={<><button className="btn-outline" onClick={() => setBlocked(0)}>Stay signed in</button><button className="btn-danger" onClick={() => void signOut(true)}>Discard and sign out</button></>}>
        <p className="text-sm">You have <b>{blocked}</b> change(s) that have not reached the server yet. Signing out deletes this device&apos;s local data, including those changes. Connect to the internet and wait for “Sync completed” to keep them.</p>
      </Modal>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const isActive = useActive();
  const router = useRouter();
  const path = usePathname();
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setOpen(false); } // close the drawer on navigation

  // Precache every app screen once signed in so the app opens offline.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    void navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: 'precache', paths: [...APP_ROUTES, '/offline'] })).catch(() => undefined);
  }, []);

  // Global shortcut: "/" or Ctrl/Cmd+K opens search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /input|textarea|select/i.test((e.target as HTMLElement)?.tagName ?? '');
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); router.push('/search'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router]);

  const tabs = NAV.flatMap((s) => s.items).filter((i) => MOBILE_TABS.includes(i.href));
  return (
    <div className="min-h-dvh md:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 overflow-y-auto border-r border-border bg-surface px-3 py-4 md:block">
        <Link href="/" className="mb-5 flex items-center gap-2 px-3 text-base font-semibold"><img src="/icon.svg" alt="" className="h-7 w-7" /> Life Planner</Link>
        <NavLinks />
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-surface px-3 py-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between px-3"><span className="font-semibold">Life Planner</span>
              <button className="btn-ghost p-1" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button></div>
            <NavLinks onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-border bg-bg/90 px-3 backdrop-blur md:px-6">
          <button className="btn-ghost h-9 w-9 p-0 md:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={18} /></button>
          <Link href="/search" className="input flex h-9 max-w-md flex-1 items-center gap-2 text-muted" aria-label="Search">
            <Search size={15} /> <span className="truncate">Search everything…</span><kbd className="ml-auto hidden rounded border border-border px-1.5 text-[10px] sm:inline">/</kbd>
          </Link>
          <div className="ml-auto flex items-center gap-1"><SyncPill /><Bellbutton /><ThemeToggle /><UserMenu /></div>
        </header>
        <main className="mx-auto w-full max-w-7xl px-3 pb-24 pt-5 md:px-6 md:pb-10">{children}</main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Quick">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} className={cx('flex flex-col items-center gap-0.5 py-2 text-[10px]', isActive(t.href) ? 'text-blue font-semibold' : 'text-muted')}>
            <t.icon size={18} /> {t.label.replace('My ', '').replace(' Pipeline', '')}
          </Link>
        ))}
      </nav>
    </div>
  );
}
