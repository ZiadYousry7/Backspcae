'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MapPin, Plus } from 'lucide-react';
import { today, tripPhase, tripSchema, type Row } from '@lp/core';
import { useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, money } from '@/lib/format';
import { CrudModal } from '@/components/crud';
import { tripFields, type Trip } from '@/components/travel';
import { Badge, Empty, PageHeader, Spinner, Tabs } from '@/components/ui';

type Phase = 'upcoming' | 'current' | 'past';

export default function TravelPage() {
  const trips = useRows<Trip>('trips');
  const expenses = useRows<Row<'trip_expenses'>>('trip_expenses');
  const { settings } = useMe();
  const router = useRouter();
  const [tab, setTab] = useState<Phase>('upcoming');
  const [edit, setEdit] = useState<'new' | null>(null);
  if (!trips) return <Spinner />;
  const t = today();
  const by = (p: Phase) => trips.filter((x) => tripPhase(x, t) === p);
  const list = by(tab).sort((a, b) => (tab === 'past' ? b.start_date.localeCompare(a.start_date) : a.start_date.localeCompare(b.start_date)));
  const spent = (id: string, cur: string) => (expenses ?? []).filter((e) => e.trip_id === id && e.currency === cur).reduce((a, e) => a + e.amount_minor, 0);
  return (
    <div>
      <PageHeader title="Travel" actions={<button className="btn-primary" onClick={() => setEdit('new')}><Plus size={14} /> Trip</button>} />
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ id: 'current', label: `Now (${by('current').length})` }, { id: 'upcoming', label: `Upcoming (${by('upcoming').length})` }, { id: 'past', label: `Past (${by('past').length})` }]} />
      {!list.length ? <Empty title={`No ${tab === 'current' ? 'current' : tab} trips`} action={<button className="btn-primary" onClick={() => setEdit('new')}>Plan a trip</button>} /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.map((x) => { const days = Math.round((new Date(x.start_date).getTime() - new Date(t).getTime()) / 864e5); return (
          <Link key={x.id} href={`/travel/view?id=${x.id}`} className="card block hover:border-blue">
            <div className="flex items-start gap-2"><b className="flex-1">{x.title}</b>{tab === 'upcoming' && <Badge>in {days} days</Badge>}{tab === 'current' && <Badge color="#7FC8A9">Travelling</Badge>}</div>
            <div className="mt-1 flex items-center gap-1 text-sm text-muted"><MapPin size={13} />{x.destination}{x.country ? `, ${x.country}` : ''}</div>
            <div className="text-xs text-muted">{fmtDate(x.start_date)} → {fmtDate(x.end_date)}</div>
            {x.budget_minor ? <div className="mt-2 text-xs">Spent {money(spent(x.id, x.currency), x.currency)} of {money(x.budget_minor, x.currency)}</div> : null}</Link>); })}</div>)}
      <CrudModal entity="trips" title="trip" schema={tripSchema} value={edit} onClose={() => setEdit(null)} wide fields={tripFields}
        defaults={{ currency: settings?.base_currency ?? 'EGP', start_date: t, end_date: t, companions: [] }}
        transform={(v) => { const id = crypto.randomUUID(); setTimeout(() => router.push(`/travel/view?id=${id}`), 50); return { ...v, id }; }} />
    </div>
  );
}
