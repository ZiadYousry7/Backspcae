'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { subDays } from 'date-fns';
import { Download } from 'lucide-react';
import {
  MOOD_LABEL, activityTotals, goalSummary, habitStats, moodDistribution, readingStats, taskMetrics, today, toDateKey, weeklyThroughput,
  type Goal, type GoalMilestone, type Habit, type HabitLog, type Row, type Task, type Transaction,
} from '@lp/core';
import { useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, money, weekStartsOn } from '@/lib/format';
import { exportCsv, exportPdf, exportXlsx, table } from '@/lib/reports';
import { BarsChart } from '@/components/charts';
import { Card, PageHeader, Segmented, Spinner, Stat, Tabs } from '@/components/ui';

type Range = '30' | '90' | '365';

export default function AnalyticsPage() {
  const me = useMe();
  const tasks = useRows<Task>('tasks');
  const habits = useRows<Habit>('habits');
  const logs = useRows<HabitLog>('habit_logs');
  const goals = useRows<Goal>('goals');
  const ms = useRows<GoalMilestone>('goal_milestones');
  const txns = useRows<Transaction>('transactions');
  const acts = useRows<Row<'activities'>>('activities');
  const books = useRows<Row<'books'>>('books');
  const sessions = useRows<Row<'reading_sessions'>>('reading_sessions');
  const moods = useRows<Row<'mood_logs'>>('mood_logs');
  const journal = useRows<Row<'journal_entries'>>('journal_entries');
  const [tab, setTab] = useState<'personal' | 'professional'>('personal');
  const [range, setRange] = useState<Range>('30');
  const t = today();
  const from = toDateKey(subDays(new Date(), Number(range)));
  const ws = weekStartsOn(me.settings?.week_start);

  const d = useMemo(() => {
    if (!tasks || !habits || !logs || !goals || !ms || !txns || !acts || !books || !sessions || !moods || !journal) return null;
    const personal = tasks.filter((x) => x.workspace === 'personal' && x.owner_id === me.user.id && !x.parent_task_id);
    const work = tasks.filter((x) => x.workspace === 'work' && !x.parent_task_id && (x.assignee_id === me.user.id || (!x.assignee_id && x.owner_id === me.user.id)));
    const activeHabits = habits.filter((h) => !h.is_archived);
    const hs = activeHabits.map((h) => ({ h, s: habitStats(h, logs, from, t, ws as 0 | 1 | 6) }));
    const hScheduled = hs.reduce((a, x) => a + x.s.scheduled, 0), hDone = hs.reduce((a, x) => a + x.s.completed, 0);
    const inR = txns.filter((x) => x.occurred_on >= from && x.occurred_on <= t && x.kind !== 'transfer');
    const fin = Object.values(inR.reduce<Record<string, { currency: string; income: number; expenses: number }>>((a, x) => {
      const c = (a[x.currency] ??= { currency: x.currency, income: 0, expenses: 0 });
      if (x.kind === 'income') c.income += x.amount_minor; else c.expenses += x.amount_minor;
      return a; }, {}));
    const moodScoped = moods.filter((m) => m.log_date >= from && m.log_date <= t);
    return {
      pm: taskMetrics(personal, t, from, t), wm: taskMetrics(work, t, from, t),
      pThroughput: weeklyThroughput(personal, from, t).map((w) => ({ ...w, label: fmtDate(w.week, 'd MMM') })),
      wThroughput: weeklyThroughput(work, from, t).map((w) => ({ ...w, label: fmtDate(w.week, 'd MMM') })),
      habitRate: hScheduled ? Math.round((hDone / hScheduled) * 100) : null, hs,
      goals: goalSummary(goals, t, ms), fin,
      fit: activityTotals(acts, from, t),
      read: readingStats(books, sessions, Number(t.slice(0, 4)), t), pagesInRange: sessions.filter((s) => s.session_date >= from && s.session_date <= t).reduce((a, s) => a + s.pages_read, 0),
      mood: moodDistribution(moodScoped, ''), journalCount: journal.filter((j) => j.entry_date >= from && j.entry_date <= t).length,
      workByStatus: ['backlog', 'todo', 'in_progress', 'under_review', 'blocked'].map((s) => ({ status: s, count: work.filter((x) => x.status === s).length })),
    };
  }, [tasks, habits, logs, goals, ms, txns, acts, books, sessions, moods, journal, me.user.id, from, t, ws]);
  if (!d) return <Spinner />;
  const pct = (n: number | null) => (n === null ? '—' : `${n}%`);
  const personalTables = () => [
    table('Personal summary', [
      ['Personal tasks completed', d.pm.completedInRange], ['Personal tasks overdue', d.pm.overdue], ['Task completion rate', pct(d.pm.completionRate)],
      ['Habit completion rate', pct(d.habitRate)], ['Active goals', d.goals.active], ['Goal average progress', `${d.goals.averageProgress}%`],
      ['Workout sessions', d.fit.sessions], ['Active minutes', d.fit.minutes], ['Distance (km)', d.fit.distanceKm], ['Pages read', d.pagesInRange],
      ['Days with mood logged', d.mood.logged], ['Average mood (1–5)', d.mood.average ?? '—'], ['Journal entries', d.journalCount],
      ...d.fin.flatMap((f) => [[`Income (${f.currency})`, money(f.income, f.currency)], [`Expenses (${f.currency})`, money(f.expenses, f.currency)]]),
    ] as [string, string | number][], [{ header: 'Metric', value: (r) => r[0] }, { header: 'Value', value: (r) => r[1] }]),
    table('Habits', d.hs, [{ header: 'Habit', value: (x) => x.h.name }, { header: 'Completion %', value: (x) => x.s.completionRate }, { header: 'Current streak', value: (x) => x.s.currentStreak }, { header: 'Longest streak', value: (x) => x.s.longestStreak }]),
  ];
  const workTables = () => [table('Professional summary', [
    ['Open work tasks', d.wm.open], ['Overdue', d.wm.overdue], ['Completed', d.wm.completedInRange], ['Completion rate', pct(d.wm.completionRate)], ['On-time rate', pct(d.wm.onTimeRate)], ['Average cycle (days)', d.wm.avgCycleDays ?? '—'],
  ] as [string, string | number][], [{ header: 'Metric', value: (r) => r[0] }, { header: 'Value', value: (r) => r[1] }])];
  const tables = tab === 'personal' ? personalTables : workTables;
  const title = `${tab === 'personal' ? 'Personal' : 'Professional'} analytics — last ${range} days`;
  return (
    <div>
      <PageHeader title="Analytics" subtitle="Personal and professional performance are kept separate. Personal analytics are visible only to you."
        actions={<><Segmented value={range} onChange={setRange} options={[{ id: '30', label: '30 days' }, { id: '90', label: 'Quarter' }, { id: '365', label: 'Year' }]} />
          <button className="btn-outline" onClick={() => exportCsv(`${tab}-analytics-${t}`, tables()[0]!)}>CSV</button>
          <button className="btn-outline" onClick={() => void exportXlsx(`${tab}-analytics-${t}`, tables())}><Download size={14} /> Excel</button>
          <button className="btn-outline" onClick={() => void exportPdf(`${tab}-analytics-${t}`, title, tables(), [`${fmtDate(from)} – ${fmtDate(t)}`])}><Download size={14} /> PDF</button></>} />
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ id: 'personal', label: 'Personal' }, { id: 'professional', label: 'Professional' }]} />
      {tab === 'personal' ? <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Tasks completed" value={d.pm.completedInRange} tone="green" hint={`${d.pm.overdue} overdue now`} /><Stat label="Habit completion" value={pct(d.habitRate)} tone="blue" />
          <Stat label="Goals avg progress" value={`${d.goals.averageProgress}%`} tone="lavender" hint={`${d.goals.active} active · ${d.goals.overdue} overdue`} /><Stat label="Average mood" value={d.mood.average ?? '—'} tone="yellow" hint={`${d.mood.logged} days logged`} />
          <Stat label="Active minutes" value={d.fit.minutes} tone="green" hint={`${d.fit.sessions} sessions · ${d.fit.distanceKm} km`} /><Stat label="Pages read" value={d.pagesInRange} tone="blue" hint={`${d.read.streak}-day streak`} />
          <Stat label="Journal entries" value={d.journalCount} tone="lavender" /><Stat label="Books this year" value={d.read.booksCompletedYear} tone="coral" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Personal tasks per week"><BarsChart data={d.pThroughput} x="label" bars={[{ key: 'created', label: 'Created', color: '#8EC5FF' }, { key: 'completed', label: 'Completed', color: '#7FC8A9' }]} /></Card>
          <Card title="Money (per currency — never combined)">{!d.fin.length ? <p className="muted">No transactions in this period.</p> : <table className="w-full text-sm"><thead className="text-left text-xs text-muted"><tr><th>Currency</th><th>Income</th><th>Expenses</th><th>Net</th></tr></thead>
            <tbody>{d.fin.map((f) => <tr key={f.currency} className="border-t border-border"><td className="py-1">{f.currency}</td><td className="text-green">{money(f.income, f.currency)}</td><td className="text-coral">{money(f.expenses, f.currency)}</td><td className="font-medium">{money(f.income - f.expenses, f.currency)}</td></tr>)}</tbody></table>}
            <Link href="/finance" className="mt-2 inline-block text-xs text-blue">Finance details</Link></Card>
          <Card title="Habits">{!d.hs.length ? <p className="muted">No active habits.</p> : <ul className="space-y-1 text-sm">{d.hs.sort((a, b) => b.s.completionRate - a.s.completionRate).map((x) => <li key={x.h.id} className="flex justify-between"><span>{x.h.name}</span><span className="text-muted">{x.s.completionRate}% · streak {x.s.currentStreak}</span></li>)}</ul>}</Card>
          <Card title="Mood">{d.mood.logged ? <ul className="space-y-1 text-sm">{(Object.keys(d.mood.counts) as (keyof typeof MOOD_LABEL)[]).map((k) => <li key={k} className="flex justify-between"><span>{MOOD_LABEL[k]}</span><span className="text-muted">{d.mood.counts[k]} days</span></li>)}</ul> : <p className="muted">No mood logged.</p>}
            <Link href="/pixels" className="mt-2 inline-block text-xs text-blue">Year in Pixels</Link></Card>
        </div>
      </div> : <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <Stat label="Open" value={d.wm.open} tone="blue" /><Stat label="Overdue" value={d.wm.overdue} tone="coral" /><Stat label="Completed" value={d.wm.completedInRange} tone="green" />
          <Stat label="Completion rate" value={pct(d.wm.completionRate)} tone="lavender" /><Stat label="On-time" value={pct(d.wm.onTimeRate)} tone="yellow" /><Stat label="Avg cycle" value={d.wm.avgCycleDays === null ? '—' : `${d.wm.avgCycleDays} d`} tone="blue" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="My work tasks per week"><BarsChart data={d.wThroughput} x="label" bars={[{ key: 'created', label: 'Created', color: '#8EC5FF' }, { key: 'completed', label: 'Completed', color: '#7FC8A9' }]} /></Card>
          <Card title="Open work by status"><BarsChart data={d.workByStatus.map((x) => ({ ...x, label: x.status.replace('_', ' ') }))} x="label" bars={[{ key: 'count', label: 'Tasks', color: '#C3B1E1' }]} /></Card>
        </div>
        {me.org && <p className="text-sm">Team and organization metrics are in the <Link href="/work" className="text-blue">Executive view</Link>.</p>}
      </div>}
    </div>
  );
}
