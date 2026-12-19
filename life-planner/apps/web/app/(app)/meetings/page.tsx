'use client';
import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { format } from 'date-fns';
import { Plus } from 'lucide-react';
import type { Meeting } from '@lp/core';
import { useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, fmtTime, label } from '@/lib/format';
import { MeetingDetail, NewMeetingModal } from '@/components/meetings';
import { Card, Empty, PageHeader, Segmented, Spinner } from '@/components/ui';

function MeetingsPage() {
  const params = useSearchParams();
  const meetings = useRows<Meeting>('meetings');
  const { org } = useMe();
  const [when, setWhen] = useState<'upcoming' | 'past' | 'all'>('upcoming');
  const [ws, setWs] = useState<'all' | 'personal' | 'work'>('all');
  const [openId, setOpenId] = useState<string | null>(params.get('open'));
  const [modal, setModal] = useState<'personal' | 'work' | null>(null);
  const now = new Date().toISOString();
  const list = useMemo(() => (meetings ?? []).filter((m) => (ws === 'all' || m.workspace === ws) && (when === 'all' || (when === 'upcoming' ? (m.ends_at ?? m.starts_at) >= now : (m.ends_at ?? m.starts_at) < now)))
    .sort((a, b) => (when === 'past' ? b.starts_at.localeCompare(a.starts_at) : a.starts_at.localeCompare(b.starts_at))), [meetings, ws, when, now]);
  if (!meetings) return <Spinner />;
  const open = meetings.find((m) => m.id === openId);
  const groups = new Map<string, Meeting[]>();
  for (const m of list) { const k = format(new Date(m.starts_at), 'yyyy-MM-dd'); groups.set(k, [...(groups.get(k) ?? []), m]); }
  return (
    <div>
      <PageHeader title="Meetings" subtitle="Agenda, minutes, decisions and action items that become tracked follow-up tasks."
        actions={<><Segmented value={when} onChange={setWhen} options={[{ id: 'upcoming', label: 'Upcoming' }, { id: 'past', label: 'Past' }, { id: 'all', label: 'All' }]} />
          <Segmented value={ws} onChange={setWs} options={[{ id: 'all', label: 'All' }, { id: 'personal', label: 'Personal' }, { id: 'work', label: 'Work' }]} />
          <button className="btn-outline" onClick={() => setModal('personal')}><Plus size={14} /> Personal</button>
          {org && <button className="btn-primary" onClick={() => setModal('work')}><Plus size={14} /> Work meeting</button>}</>} />
      {!list.length ? <Empty title="No meetings" /> : (
        <div className="space-y-4">{[...groups].map(([d, ms]) => (
          <Card key={d} title={fmtDate(d, 'EEEE, d MMM yyyy')}>
            <div className="space-y-2">{ms.map((m) => (
              <button key={m.id} className="flex w-full items-center gap-3 rounded-xl border border-border p-2 text-left text-sm hover:bg-surface-2" onClick={() => setOpenId(m.id)}>
                <span className="w-24 text-xs text-muted">{fmtTime(m.starts_at)}{m.ends_at ? `–${fmtTime(m.ends_at)}` : ''}</span>
                <span className="flex-1 font-medium">{m.title}</span>
                {m.npd_project_id && <span className="chip bg-lavender-soft">NPD</span>}
                {m.series_key && <span className="chip bg-surface-2">Series</span>}
                <span className="chip bg-surface-2">{m.workspace === 'work' ? 'Work' : 'Personal'}</span>
                <span className="text-xs text-muted">{label(m.status)}</span>
              </button>))}</div>
          </Card>))}</div>
      )}
      {open && <MeetingDetail m={open} onClose={() => setOpenId(null)} />}
      <NewMeetingModal open={!!modal} onClose={() => setModal(null)} workspace={modal ?? 'personal'} />
    </div>
  );
}
export default function Page() { return <Suspense fallback={<Spinner />}><MeetingsPage /></Suspense>; }
