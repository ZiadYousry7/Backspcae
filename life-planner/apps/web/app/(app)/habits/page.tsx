'use client';
import { useMemo, useState } from 'react';
import { addDays } from 'date-fns';
import { Check, Plus } from 'lucide-react';
import { HABIT_FREQUENCIES, HABIT_TYPES, habitSchema, habitStats, habitsForDay, isDone, isScheduled, parseDateKey, toDateKey, today, type Habit, type HabitLog } from '@lp/core';
import { useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { useLog } from '@/lib/habit-log';
import { fmtDate, label, weekStartsOn } from '@/lib/format';
import { CrudModal } from '@/components/crud';
import { opts, type FieldSpec } from '@/components/form';
import { Card, Empty, PageHeader, Progress, Spinner, Stat, cx } from '@/components/ui';

const fields: FieldSpec[] = [
  { name: 'name', label: 'Habit', type: 'text', required: true, span: 2 },
  { name: 'description', label: 'Description', type: 'textarea', rows: 2 },
  { name: 'habit_type', label: 'Type', type: 'select', required: true, options: opts(HABIT_TYPES, { boolean: 'Yes / No', numeric: 'Number', duration: 'Duration (minutes)', count: 'Count' }) },
  { name: 'target_value', label: 'Daily target', type: 'number', min: 0, required: true, showIf: (v) => v.habit_type !== 'boolean' },
  { name: 'unit', label: 'Unit', type: 'text', showIf: (v) => v.habit_type !== 'boolean', placeholder: 'glasses, pages, minutes…' },
  { name: 'frequency', label: 'Frequency', type: 'select', required: true, options: opts(HABIT_FREQUENCIES) },
  { name: 'schedule_days', label: 'Days', type: 'weekdays', showIf: (v) => v.frequency === 'daily' || v.frequency === 'custom' },
  { name: 'times_per_period', label: 'Times per period', type: 'int', min: 1, max: 31, showIf: (v) => v.frequency === 'weekly' || v.frequency === 'monthly' },
  { name: 'start_date', label: 'Start date', type: 'date', required: true },
  { name: 'reminder_time', label: 'Reminder time', type: 'time' },
  { name: 'color', label: 'Color', type: 'color' },
  { name: 'is_archived', label: 'Archived', type: 'checkbox', placeholder: 'Archive (hide from today)' },
];


function Heatmap({ h, logs }: { h: Habit; logs: HabitLog[] }) {
  const on = today();
  const days = Array.from({ length: 84 }, (_, i) => toDateKey(addDays(parseDateKey(on), i - 83)));
  const map = new Map(logs.filter((l) => l.habit_id === h.id).map((l) => [l.log_date, l.value]));
  return (
    <div className="grid grid-flow-col grid-rows-7 gap-0.5" aria-label="Last 12 weeks">
      {days.map((d) => { const v = map.get(d); const done = isDone(h, v); const sched = isScheduled(h, d); return (
        <div key={d} title={`${fmtDate(d)}: ${v ?? 0}${h.unit ? ' ' + h.unit : ''}`} className="h-2.5 w-2.5 rounded-[3px]"
          style={{ background: done ? h.color : v ? `${h.color}66` : sched ? 'var(--surface-2)' : 'transparent', outline: sched ? undefined : '1px dashed var(--border)' }} />); })}
    </div>
  );
}

export default function HabitsPage() {
  const habits = useRows<Habit>('habits');
  const logs = useRows<HabitLog>('habit_logs');
  const { settings } = useMe();
  const log = useLog();
  const [edit, setEdit] = useState<Habit | 'new' | null>(null);
  const [day, setDay] = useState(today());
  const active = useMemo(() => (habits ?? []).filter((h) => !h.is_archived), [habits]);
  const todayList = useMemo(() => habitsForDay(active, logs ?? [], day), [active, logs, day]);
  if (!habits || !logs) return <Spinner />;
  const from = toDateKey(addDays(parseDateKey(today()), -89));
  const done = todayList.filter((x) => x.done).length;
  return (
    <div>
      <PageHeader title="Habits" subtitle="Track daily, weekly and monthly habits with streaks and completion rates."
        actions={<><input type="date" className="input w-40" value={day} max={today()} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Day" />
          <button className="btn-primary" onClick={() => setEdit('new')}><Plus size={14} /> Habit</button></>} />
      <Card title={`${day === today() ? 'Today' : fmtDate(day)} · ${done}/${todayList.length} done`} className="mb-4">
        <Progress value={todayList.length ? (done / todayList.length) * 100 : 0} className="mb-3" />
        {!todayList.length ? <p className="muted">No habits scheduled for this day.</p> : (
          <div className="grid gap-2 sm:grid-cols-2">{todayList.map(({ habit: h, value, done: ok }) => (
            <div key={h.id} className="flex items-center gap-2 rounded-xl border border-border p-2" data-testid="habit-today">
              {h.habit_type === 'boolean' ? (
                <button aria-label={ok ? `Undo ${h.name}` : `Complete ${h.name}`} onClick={() => void log(h, day, ok ? 0 : 1)}
                  className={cx('flex h-7 w-7 items-center justify-center rounded-full border-2')} style={{ borderColor: h.color, background: ok ? h.color : 'transparent', color: 'white' }}>{ok && <Check size={14} />}</button>
              ) : (
                <input type="number" min={0} className="input w-20 py-1" defaultValue={value || ''} key={`${h.id}${day}${value}`} aria-label={`${h.name} value`}
                  onBlur={(e) => { const v = Number(e.target.value || 0); if (v !== value) void log(h, day, v); }} />
              )}
              <span className="flex-1 text-sm font-medium">{h.name}</span>
              <span className="text-xs text-muted">{h.habit_type === 'boolean' ? '' : `${value}/${h.target_value} ${h.unit ?? ''}`}</span>
            </div>))}</div>)}
      </Card>
      {!habits.length ? <Empty title="No habits yet" hint="Start small: water, prayer, reading, walking, sleep." /> : (
        <div className="grid gap-3 md:grid-cols-2">{habits.map((h) => { const s = habitStats(h, logs, h.start_date > from ? h.start_date : from, today(), weekStartsOn(settings?.week_start) === 0 ? 0 : weekStartsOn(settings?.week_start) === 1 ? 1 : 6); return (
          <Card key={h.id} className={h.is_archived ? 'opacity-60' : ''}>
            <button className="mb-2 flex w-full items-center gap-2 text-left" onClick={() => setEdit(h)}><span className="h-3 w-3 rounded-full" style={{ background: h.color }} /><b className="flex-1">{h.name}</b>
              <span className="text-xs text-muted">{label(h.frequency)}{h.is_archived ? ' · archived' : ''}</span></button>
            <div className="mb-3 grid grid-cols-3 gap-2"><Stat label="Current streak" value={s.currentStreak} tone="green" /><Stat label="Longest" value={s.longestStreak} tone="yellow" /><Stat label="90-day rate" value={`${s.completionRate}%`} tone="blue" /></div>
            <Heatmap h={h} logs={logs} />
          </Card>); })}</div>)}
      <CrudModal entity="habits" title="habit" fields={fields} schema={habitSchema} value={edit} onClose={() => setEdit(null)} wide
        defaults={{ habit_type: 'boolean', target_value: 1, frequency: 'daily', schedule_days: [0, 1, 2, 3, 4, 5, 6], times_per_period: 1, start_date: today(), color: '#7FC8A9', is_archived: false }}
        transform={(v) => ({ ...v, target_value: v.habit_type === 'boolean' ? 1 : v.target_value, schedule_days: (v.schedule_days as number[] | null)?.length ? v.schedule_days : [0, 1, 2, 3, 4, 5, 6], times_per_period: v.times_per_period ?? 1 })} />
    </div>
  );
}
