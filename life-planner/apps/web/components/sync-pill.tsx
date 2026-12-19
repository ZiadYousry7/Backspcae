'use client';
import Link from 'next/link';
import { AlertTriangle, Check, Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { useApp } from '@/lib/app-context';
import { cx } from './ui';

/** Decision 1: always-visible sync state — Online / Offline / Syncing / Sync completed / Sync failed / Pending. */
export function SyncPill() {
  const { status, syncNow } = useApp();
  const s = !status.online ? 'offline' : status.state === 'syncing' ? 'syncing' : status.conflicts ? 'conflict' : status.state === 'error' ? 'error' : status.pending ? 'pending' : status.state === 'synced' ? 'synced' : 'online';
  const view = {
    offline: { icon: CloudOff, text: `Offline${status.pending ? ` · ${status.pending} pending` : ''}`, cls: 'bg-surface-2 text-muted' },
    syncing: { icon: RefreshCw, text: 'Syncing…', cls: 'bg-blue-soft' },
    conflict: { icon: AlertTriangle, text: `${status.conflicts} conflict${status.conflicts > 1 ? 's' : ''}`, cls: 'bg-coral-soft' },
    error: { icon: AlertTriangle, text: 'Sync failed', cls: 'bg-coral-soft' },
    pending: { icon: Cloud, text: `${status.pending} pending`, cls: 'bg-yellow-soft' },
    synced: { icon: Check, text: 'Sync completed', cls: 'bg-green-soft' },
    online: { icon: Cloud, text: 'Online', cls: 'bg-green-soft' },
  }[s];
  const Icon = view.icon;
  return (
    <div className="flex items-center gap-1">
      <Link href="/sync" title={status.lastError ?? (status.lastSyncAt ? `Last sync ${new Date(status.lastSyncAt).toLocaleString()}` : 'Not synced yet')}
        className={cx('chip h-8 px-3', view.cls)} data-testid="sync-status" data-state={s}>
        <Icon size={14} className={s === 'syncing' ? 'animate-spin' : ''} /> <span className="hidden sm:inline">{view.text}</span>
      </Link>
      <button className="btn-ghost h-8 w-8 p-0" onClick={() => void syncNow()} disabled={!status.online || s === 'syncing'} aria-label="Sync now"><RefreshCw size={15} /></button>
    </div>
  );
}
