'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, Plus, Trash2 } from 'lucide-react';
import { eachDayOfInterval } from 'date-fns';
import { CURRENCIES, TRIP_ITEM_KINDS, convert, parseDateKey, toDateKey, today, tripItemSchema, tripPhase, tripSchema, type Row } from '@lp/core';
import { useMutate, useRow, useRows } from '@/lib/app-context';
import { fmtDate, label, money } from '@/lib/format';
import { CrudModal } from '@/components/crud';
import { opts } from '@/components/form';
import { tripFields, type Trip } from '@/components/travel';
import { Badge, Card, Empty, PageHeader, Progress, Spinner, Stat, Tabs, cx } from '@/components/ui';

type Item = Row<'trip_items'>;
type Pack = Row<'trip_packing_items'>;
type Expense = Row<'trip_expenses'>;
const eachDayKey = (a: string, b: string) => (b < a ? [a] : eachDayOfInterval({ start: parseDateKey(a), end: parseDateKey(b) }).map(toDateKey));
const EXPENSE_CATS = ['transport', 'accommodation', 'food', 'activities', 'shopping', 'visa', 'insurance', 'other'];

function TripView() {
  const id = useSearchParams().get('id') ?? '';
  const trip = useRow<Trip>('trips', id);
  const items = useRows<Item>('trip_items');
  const packing = useRows<Pack>('trip_packing_items');
  const expenses = useRows<Expense>('trip_expenses');
  const rates = useRows<Row<'exchange_rates'>>('exchange_rates');
  const { create, update, remove } = useMutate();
  const router = useRouter();
  const [tab, setTab] = useState<'itinerary' | 'packing' | 'expenses' | 'details'>('itinerary');
  const [editTrip, setEditTrip] = useState<Trip | null>(null);
  const [editItem, setEditItem] = useState<Item | 'new' | null>(null);
  const [editExp, setEditExp] = useState<Expense | 'new' | null>(null);
  const [pack, setPack] = useState('');
  if (trip === undefined || !items || !packing || !expenses) return <Spinner />;
  if (!trip) return <Empty title="Trip not found" hint="It may have been deleted, or it has not synced to this device yet." />;
  const its = items.filter((i) => i.trip_id === id);
  const pk = packing.filter((p) => p.trip_id === id).sort((a, b) => Number(a.is_packed) - Number(b.is_packed) || a.label.localeCompare(b.label));
  const ex = expenses.filter((e) => e.trip_id === id).sort((a, b) => b.spent_on.localeCompare(a.spent_on));
  const days = eachDayKey(trip.start_date, trip.end_date);
  const byCur = ex.reduce<Record<string, number>>((a, e) => ({ ...a, [e.currency]: (a[e.currency] ?? 0) + e.amount_minor }), {});
  const rateList = (rates ?? []).map((r) => ({ base: r.base, quote: r.quote, rate: Number(r.rate) }));
  let inTrip = 0; const missing: string[] = [];
  for (const [c, v] of Object.entries(byCur)) { try { inTrip += convert({ amount_minor: v, currency: c }, trip.currency, rateList).amount_minor; } catch { missing.push(c); } }
  const phase = tripPhase(trip, today());
  return (
    <div>
      <PageHeader title={trip.title} subtitle={`${trip.destination}${trip.country ? `, ${trip.country}` : ''} · ${fmtDate(trip.start_date)} → ${fmtDate(trip.end_date)} · ${days.length} days`}
        actions={<><Badge>{label(phase)}</Badge><button className="btn-outline" onClick={() => setEditTrip(trip)}>Edit</button></>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Itinerary items" value={its.length} tone="blue" /><Stat label="Packed" value={`${pk.filter((p) => p.is_packed).length}/${pk.length}`} tone="green" />
        <Stat label={`Spent (${trip.currency})`} value={missing.length ? `${money(inTrip, trip.currency)}*` : money(inTrip, trip.currency)} tone="coral" hint={missing.length ? `*excludes ${missing.join(', ')} — no exchange rate` : undefined} />
        <Stat label="Budget" value={trip.budget_minor ? money(trip.budget_minor, trip.currency) : '—'} tone="yellow" hint={trip.budget_minor ? `${Math.round((inTrip / trip.budget_minor) * 100)}% used` : undefined} />
      </div>
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ id: 'itinerary', label: 'Itinerary' }, { id: 'packing', label: 'Packing list' }, { id: 'expenses', label: 'Expenses' }, { id: 'details', label: 'Details' }]} />
      {tab === 'itinerary' && <div className="space-y-3">
        <div className="text-right"><button className="btn-primary" onClick={() => setEditItem('new')}><Plus size={14} /> Item</button></div>
        {[...days.map((d) => ({ key: d, title: fmtDate(d, 'EEEE d MMM'), list: its.filter((i) => i.day_date === d) })), { key: 'none', title: 'Unscheduled (places, documents, ideas)', list: its.filter((i) => !i.day_date || !days.includes(i.day_date)) }]
          .filter((g) => g.list.length || g.key !== 'none').map((g) => <Card key={g.key} title={g.title}>
            {!g.list.length ? <p className="text-xs text-muted">Nothing planned.</p> : <ul className="divide-y divide-border">{g.list.sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? '') || a.sort_order - b.sort_order).map((i) => <li key={i.id} className="flex items-center gap-2 py-1.5 text-sm">
              <button aria-label="Toggle done" onClick={() => update('trip_items', i.id, { is_done: !i.is_done })} className={cx('flex h-5 w-5 items-center justify-center rounded border border-border', i.is_done && 'bg-green')}>{i.is_done && <Check size={12} />}</button>
              <button className="flex-1 text-left" onClick={() => setEditItem(i)}><span className={cx(i.is_done && 'line-through text-muted')}>{i.start_time ? `${i.start_time.slice(0, 5)} · ` : ''}{i.title}</span>
                <span className="ml-2 text-xs text-muted">{label(i.kind)}{i.location ? ` · ${i.location}` : ''}{i.confirmation_code ? ` · #${i.confirmation_code}` : ''}</span></button></li>)}</ul>}</Card>)}
      </div>}
      {tab === 'packing' && <Card>
        <form className="mb-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!pack.trim()) return; await create('trip_packing_items', { trip_id: id, label: pack.trim().slice(0, 200), quantity: 1, is_packed: false }); setPack(''); }}>
          <input className="input" placeholder="Add item (e.g. Passport)" value={pack} onChange={(e) => setPack(e.target.value)} /><button className="btn-primary">Add</button></form>
        <Progress value={pk.length ? (pk.filter((p) => p.is_packed).length / pk.length) * 100 : 0} className="mb-3" />
        {!pk.length ? <p className="muted">Empty list.</p> : <ul className="divide-y divide-border">{pk.map((p) => <li key={p.id} className="flex items-center gap-2 py-1.5 text-sm">
          <input type="checkbox" checked={p.is_packed} onChange={() => update('trip_packing_items', p.id, { is_packed: !p.is_packed })} aria-label={`Packed ${p.label}`} />
          <span className={cx('flex-1', p.is_packed && 'line-through text-muted')}>{p.label}</span>
          <input type="number" min={1} className="input w-16 py-1" value={p.quantity} onChange={(e) => Number(e.target.value) >= 1 && update('trip_packing_items', p.id, { quantity: Math.floor(Number(e.target.value)) })} aria-label="Quantity" />
          <button className="btn-ghost" aria-label="Remove" onClick={() => remove('trip_packing_items', p.id)}><Trash2 size={14} /></button></li>)}</ul>}</Card>}
      {tab === 'expenses' && <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3 text-sm">{Object.entries(byCur).map(([c, v]) => <Badge key={c}>{money(v, c)}</Badge>)}<button className="btn-primary ml-auto" onClick={() => setEditExp('new')}><Plus size={14} /> Expense</button></div>
        {!ex.length ? <Empty title="No expenses" /> : <Card><ul className="divide-y divide-border">{ex.map((e) => <li key={e.id}><button className="flex w-full gap-3 py-1.5 text-left text-sm" onClick={() => setEditExp(e)}>
          <span className="w-16 text-muted">{fmtDate(e.spent_on, 'd MMM')}</span><span className="w-28">{label(e.category)}</span><span className="flex-1 text-muted">{e.description}</span><b>{money(e.amount_minor, e.currency)}</b></button></li>)}</ul></Card>}
      </div>}
      {tab === 'details' && <Card><dl className="grid gap-2 text-sm sm:grid-cols-2">{[['Transportation', trip.transportation], ['Accommodation', trip.accommodation], ['Companions', trip.companions.join(', ')], ['Description', trip.description], ['Notes', trip.notes]].map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="whitespace-pre-line">{v || '—'}</dd></div>)}</dl></Card>}

      {editTrip && <CrudModal entity="trips" title="trip" schema={tripSchema} value={editTrip} onClose={() => setEditTrip(null)} wide fields={tripFields} deletable={false} />}
      <CrudModal entity="trip_items" title="itinerary item" schema={tripItemSchema} value={editItem} onClose={() => setEditItem(null)} defaults={{ trip_id: id, kind: 'itinerary', day_date: trip.start_date }}
        fields={[{ name: 'title', label: 'Title', type: 'text', required: true, span: 2 }, { name: 'kind', label: 'Type', type: 'select', required: true, options: opts(TRIP_ITEM_KINDS) },
          { name: 'day_date', label: 'Day', type: 'date', hint: 'Leave empty for unscheduled' }, { name: 'start_time', label: 'Time', type: 'time' }, { name: 'location', label: 'Location', type: 'text' },
          { name: 'confirmation_code', label: 'Booking / confirmation #', type: 'text' }, { name: 'notes', label: 'Notes', type: 'textarea', span: 2 }]}
        extraValidate={(v) => (v.day_date && ((v.day_date as string) < trip.start_date || (v.day_date as string) > trip.end_date) ? { day_date: 'Day must be within the trip dates' } : ({} as Record<string, string>))}
        transform={(v, isNew) => ({ ...v, trip_id: id, ...(isNew ? { sort_order: its.length, is_done: false } : {}) })} />
      <CrudModal entity="trip_expenses" title="expense" value={editExp} onClose={() => setEditExp(null)} defaults={{ trip_id: id, currency: trip.currency, category: 'food', spent_on: today() }}
        fields={[{ name: 'category', label: 'Category', type: 'select', required: true, options: opts(EXPENSE_CATS) }, { name: 'spent_on', label: 'Date', type: 'date', required: true },
          { name: 'currency', label: 'Currency', type: 'select', required: true, options: opts(CURRENCIES) },
          { name: 'amount_minor', label: 'Amount', type: 'money', currencyField: 'currency', required: true }, { name: 'description', label: 'Description', type: 'text', span: 2 }]}
        extraValidate={(v) => (!(Number(v.amount_minor) > 0) ? { amount_minor: 'Must be greater than zero' } : ({} as Record<string, string>))}
        transform={(v) => ({ ...v, trip_id: id })} />
      <div className="mt-6 text-right"><button className="btn-ghost text-coral" onClick={async () => { if (confirm('Delete this trip and everything in it?')) { await remove('trips', id); router.push('/travel'); } }}>Delete trip</button></div>
    </div>
  );
}

export default function Page() { return <Suspense fallback={<Spinner />}><TripView /></Suspense>; }
