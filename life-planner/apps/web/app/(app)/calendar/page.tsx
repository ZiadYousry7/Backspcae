'use client';
import { useState } from 'react';
import Link from 'next/link';
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight, Download, Plus } from 'lucide-react';
import { eventSchema, parseDateKey, toDateKey, today, type Recurrence, type Row } from '@lp/core';
import { useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { KIND_COLOR, KIND_LABEL, toICS, useCalendarItems, type CalItem, type CalKind } from '@/lib/calendar';
import { downloadText } from '@/lib/download';
import { fmtDate, weekStartsOn } from '@/lib/format';
import { CrudModal } from '@/components/crud';
import { opts, type FieldSpec } from '@/components/form';
import { PageHeader, Segmented, Spinner, cx } from '@/components/ui';

type Event = Row<'events'>;
type View = 'month' | 'week' | 'agenda';
const CATS = ['personal', 'work', 'family', 'health', 'social', 'other'];
const eventFields: FieldSpec[] = [
  { name: 'title', label: 'Title', type: 'text', required: true, span: 2 }, { name: 'all_day', label: 'All day', type: 'checkbox', placeholder: 'All-day event' },
  { name: 'category', label: 'Category', type: 'select', required: true, options: opts(CATS) },
  { name: 'starts_at', label: 'Starts', type: 'datetime', required: true }, { name: 'ends_at', label: 'Ends', type: 'datetime' },
  { name: 'location', label: 'Location', type: 'text' }, { name: 'reminder_minutes', label: 'Reminder (minutes before)', type: 'int', min: 0, max: 40320 },
  { name: 'recur_freq', label: 'Repeat', type: 'select', options: opts(['daily', 'weekly', 'monthly', 'yearly']) },
  { name: 'recur_interval', label: 'Every', type: 'int', min: 1, showIf: (v) => !!v.recur_freq, clearWhenHidden: true },
  { name: 'recur_days', label: 'On days', type: 'weekdays', showIf: (v) => v.recur_freq === 'weekly', clearWhenHidden: true, span: 2 },
  { name: 'recur_until', label: 'Until', type: 'date', showIf: (v) => !!v.recur_freq, clearWhenHidden: true },
  { name: 'color', label: 'Colour', type: 'color' }, { name: 'description', label: 'Description', type: 'textarea', span: 2 },
];
const toForm = (e: Event) => { const r = e.recurrence as Recurrence | null; return { ...e, recur_freq: r?.freq ?? null, recur_interval: r?.interval ?? null, recur_days: r?.byweekday ?? [], recur_until: r?.until ?? null }; };

export default function CalendarPage() {
  const { settings } = useMe();
  const ws = weekStartsOn(settings?.week_start);
  const events = useRows<Event>('events');
  const [view, setView] = useState<View>('month');
  const [cursor, setCursor] = useState(today());
  const [hidden, setHidden] = useState<Set<CalKind>>(new Set());
  const [space, setSpace] = useState<'all' | 'personal' | 'work'>('all');
  const [edit, setEdit] = useState<Event | 'new' | null>(null);
  const [newDate, setNewDate] = useState(today());
  const c = parseDateKey(cursor);
  const range: [Date, Date] = view === 'month' ? [startOfWeek(startOfMonth(c), { weekStartsOn: ws }), endOfWeek(endOfMonth(c), { weekStartsOn: ws })]
    : view === 'week' ? [startOfWeek(c, { weekStartsOn: ws }), endOfWeek(c, { weekStartsOn: ws })] : [c, addDays(c, 30)];
  const from = toDateKey(range[0]), to = toDateKey(range[1]);
  const all = useCalendarItems(from, to);
  if (!all || !events) return <Spinner />;
  const items = all.filter((i) => !hidden.has(i.kind) && (space === 'all' || i.workspace === space));
  const days: string[] = []; for (let d = range[0]; d <= range[1]; d = addDays(d, 1)) days.push(toDateKey(d));
  const on = (d: string) => items.filter((i) => i.date === d);
  const t = today();
  const move = (n: number) => setCursor(toDateKey(view === 'month' ? addMonths(c, n) : addDays(c, n * (view === 'week' ? 7 : 30))));
  const add = (d: string) => { setNewDate(d); setEdit('new'); };
  const open = (i: CalItem) => { if (i.kind === 'event') setEdit(events.find((e) => e.id === i.id) ?? null); };
  const Chip = ({ i }: { i: CalItem }) => {
    const body = <span className={cx('block truncate rounded-md px-1.5 py-0.5 text-[11px] leading-tight text-[#1b1b1b]', i.done && 'line-through opacity-60')} style={{ background: i.color }}>{i.time && <b className="mr-1">{i.time}</b>}{i.title}</span>;
    return i.href ? <Link href={i.href} title={i.title} data-testid="cal-item">{body}</Link> : <button className="block w-full text-left" title={i.title} onClick={() => open(i)} data-testid="cal-item">{body}</button>;
  };
  return (
    <div>
      <PageHeader title="Calendar" subtitle="Events, tasks, meetings, birthdays and trips in one place."
        actions={<><button className="btn-outline" onClick={() => downloadText(`calendar-${from}-${to}.ics`, toICS(items), 'text/calendar')}><Download size={14} /> .ics</button><button className="btn-primary" onClick={() => add(cursor)}><Plus size={14} /> Event</button></>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button className="btn-ghost" aria-label="Previous" onClick={() => move(-1)}><ChevronLeft size={16} /></button>
        <button className="btn-outline" onClick={() => setCursor(t)}>Today</button>
        <button className="btn-ghost" aria-label="Next" onClick={() => move(1)}><ChevronRight size={16} /></button>
        <b className="min-w-40">{view === 'month' ? format(c, 'MMMM yyyy') : `${fmtDate(from, 'd MMM')} – ${fmtDate(to, 'd MMM yyyy')}`}</b>
        <Segmented value={view} onChange={setView} options={[{ id: 'month', label: 'Month' }, { id: 'week', label: 'Week' }, { id: 'agenda', label: 'Agenda' }]} />
        <Segmented value={space} onChange={setSpace} options={[{ id: 'all', label: 'All' }, { id: 'personal', label: 'Personal' }, { id: 'work', label: 'Work' }]} />
      </div>
      <div className="mb-3 flex flex-wrap gap-2">{(Object.keys(KIND_LABEL) as CalKind[]).map((k) => <button key={k} onClick={() => { const n = new Set(hidden); if (n.has(k)) n.delete(k); else n.add(k); setHidden(n); }}
        className={cx('chip', hidden.has(k) && 'opacity-40')}><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: KIND_COLOR[k] }} />{KIND_LABEL[k]}</button>)}</div>
      {view === 'month' && <div className="card overflow-hidden p-0">
        <div className="grid grid-cols-7 border-b border-border bg-surface-2 text-center text-xs text-muted">{days.slice(0, 7).map((d) => <div key={d} className="py-1.5">{fmtDate(d, 'EEE')}</div>)}</div>
        <div className="grid grid-cols-7">{days.map((d) => { const list = on(d); return (
          <div key={d} className={cx('group min-h-24 border-b border-r border-border p-1', !isSameMonth(parseDateKey(d), c) && 'bg-surface-2/50 opacity-60')}>
            <div className="flex items-center justify-between"><span className={cx('flex h-6 w-6 items-center justify-center rounded-full text-xs', d === t && 'bg-text text-bg font-semibold')}>{Number(d.slice(8))}</span>
              <button className="btn-ghost hidden p-0.5 group-hover:block" aria-label={`Add event on ${d}`} onClick={() => add(d)}><Plus size={12} /></button></div>
            <div className="space-y-0.5">{list.slice(0, 4).map((i) => <Chip key={i.key} i={i} />)}{list.length > 4 && <button className="text-[11px] text-muted" onClick={() => { setCursor(d); setView('agenda'); }}>+{list.length - 4} more</button>}</div>
          </div>); })}</div></div>}
      {view === 'week' && <div className="grid gap-2 md:grid-cols-7">{days.map((d) => <div key={d} className={cx('card min-h-40 p-2', d === t && 'border-text')}>
        <div className="mb-1 flex items-center justify-between text-xs"><b>{fmtDate(d, 'EEE d')}</b><button className="btn-ghost p-0.5" aria-label={`Add event on ${d}`} onClick={() => add(d)}><Plus size={12} /></button></div>
        <div className="space-y-1">{on(d).map((i) => <Chip key={i.key} i={i} />)}</div></div>)}</div>}
      {view === 'agenda' && <div className="space-y-3">{days.filter((d) => on(d).length).map((d) => <div key={d} className="card">
        <div className="mb-1 text-sm font-semibold">{fmtDate(d, 'EEEE d MMMM')}{d === t && ' · Today'}</div>
        <ul className="space-y-1">{on(d).map((i) => <li key={i.key} className="flex items-center gap-2 text-sm"><span className="w-24 text-xs text-muted">{i.time ? `${i.time}${i.endTime ? `–${i.endTime}` : ''}` : 'All day'}</span><div className="flex-1"><Chip i={i} /></div></li>)}</ul></div>)}
        {!days.some((d) => on(d).length) && <p className="muted">Nothing in the next 30 days.</p>}</div>}
      <CrudModal entity="events" title="event" schema={eventSchema} value={edit === 'new' ? 'new' : edit ? (toForm(edit) as unknown as Event) : null} onClose={() => setEdit(null)} wide fields={eventFields}
        defaults={{ title: '', all_day: false, category: 'personal', starts_at: new Date(`${newDate}T09:00`).toISOString(), ends_at: new Date(`${newDate}T10:00`).toISOString() }}
        extraValidate={(v) => (v.recur_freq === 'weekly' && !(v.recur_days as number[] | undefined)?.length ? { recur_days: 'Pick at least one day' } : ({} as Record<string, string>))}
        transform={(v) => {
          const { recur_freq, recur_interval, recur_days, recur_until, ...rest } = v;
          const recurrence = recur_freq ? { freq: recur_freq, interval: Number(recur_interval) || 1, ...(recur_freq === 'weekly' ? { byweekday: recur_days } : {}), until: recur_until || null } : null;
          return { ...rest, recurrence };
        }} />
    </div>
  );
}
