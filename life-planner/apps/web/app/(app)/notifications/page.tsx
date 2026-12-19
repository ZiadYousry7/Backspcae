'use client';
import { useState } from 'react';
import Link from 'next/link';
import { CheckCheck } from 'lucide-react';
import { type Row } from '@lp/core';
import { useMutate, useRows } from '@/lib/app-context';
import { ago, label } from '@/lib/format';
import { Empty, PageHeader, Segmented, Spinner, cx } from '@/components/ui';

type N = Row<'notifications'>;
const hrefFor = (n: N) => {
  if (!n.entity_id) return null;
  switch (n.entity_type) {
    case 'task': return `/tasks?ws=combined&open=${n.entity_id}`;
    case 'project': return `/projects/view?id=${n.entity_id}`;
    case 'npd_project': return `/npd/project?id=${n.entity_id}`;
    case 'npd_approval_request': return '/npd/approvals';
    case 'meeting': return `/meetings?open=${n.entity_id}`;
    case 'important_date': return '/occasions';
    default: return null;
  }
};

export default function NotificationsPage() {
  const rows = useRows<N>('notifications');
  const { update } = useMutate();
  const [filter, setFilter] = useState<'unread' | 'all'>('unread');
  if (!rows) return <Spinner />;
  const list = rows.filter((n) => filter === 'all' || !n.read_at).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const unread = rows.filter((n) => !n.read_at);
  const read = (n: N) => !n.read_at && update('notifications', n.id, { read_at: new Date().toISOString() });
  return (
    <div>
      <PageHeader title="Notifications" subtitle="Assignments, mentions, approvals, due dates and stage changes."
        actions={<button className="btn-outline" disabled={!unread.length} onClick={async () => { for (const n of unread) await read(n); }}><CheckCheck size={14} /> Mark all read</button>} />
      <div className="mb-3"><Segmented value={filter} onChange={setFilter} options={[{ id: 'unread', label: `Unread (${unread.length})` }, { id: 'all', label: 'All' }]} /></div>
      {!list.length ? <Empty title={filter === 'unread' ? "You're all caught up" : 'No notifications'} /> : (
        <ul className="card divide-y divide-border p-0">{list.map((n) => { const href = hrefFor(n); const body = <div className={cx('flex gap-3 px-4 py-3', !n.read_at && 'bg-blue-soft/40')}>
          <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-blue')} />
          <div className="min-w-0 flex-1"><div className="font-medium">{n.title}</div>{n.body && <div className="text-sm text-muted">{n.body}</div>}<div className="text-xs text-muted">{label(n.kind)} · {ago(n.created_at)}</div></div></div>;
          return <li key={n.id}>{href ? <Link href={href} onClick={() => read(n)}>{body}</Link> : <button className="w-full text-left" onClick={() => read(n)}>{body}</button>}</li>; })}</ul>)}
    </div>
  );
}
