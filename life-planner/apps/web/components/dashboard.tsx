'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { startOfWeek } from 'date-fns';
import { Check } from 'lucide-react';
import {
  MOOD_COLOR, MOOD_LABEL, MOODS, activityTotals, bookProgress, dayProgress, filterView, goalHealth, goalProgress, habitsForDay, isOverdue, monthSummary, moodLogId, topThree, today,
  toDateKey, upcomingDates, type Goal, type GoalMilestone, type Habit, type HabitLog, type Row, type Task, type Transaction,
} from '@lp/core';
import { useApp, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { useCalendarItems } from '@/lib/calendar';
import { useLog } from '@/lib/habit-log';
import { useSetMood } from '@/lib/mood';
import { fmtDate, fmtDateTime, money } from '@/lib/format';
import { TaskCard } from './tasks';
import { Badge, Card, Progress, cx } from './ui';

export const WIDGETS = {
  today: { title: 'Today', org: false }, top3: { title: 'Top 3 priorities', org: false }, my_day: { title: 'My Day', org: false },
  schedule: { title: "Today's schedule", org: false }, habits: { title: 'Habits', org: false }, mood: { title: 'Mood', org: false },
  overdue: { title: 'Overdue', org: false }, approvals: { title: 'Approvals waiting for me', org: true }, meetings: { title: 'Upcoming meetings', org: false },
  goals: { title: 'Goals', org: false }, dates: { title: 'Upcoming dates', org: false }, finance: { title: 'This month’s money', org: false },
  fitness: { title: 'Fitness this week', org: false }, reading: { title: 'Reading', org: false },
} as const;
export type WidgetId = keyof typeof WIDGETS;
export const DEFAULT_LAYOUT: WidgetId[] = ['today', 'top3', 'schedule', 'my_day', 'habits', 'mood', 'overdue', 'approvals', 'meetings', 'goals', 'dates', 'finance', 'fitness', 'reading'];
const WIDE: WidgetId[] = ['my_day', 'schedule'];

const open = (router: ReturnType<typeof useRouter>) => (t: Task) => router.push(`/tasks?ws=${t.workspace}&open=${t.id}`);

function TodayW() {
  const tasks = useRows<Task>('tasks'); const { profile, user } = useMe();
  const t = today(); const mine = (tasks ?? []).filter((x) => !x.parent_task_id && (x.workspace === 'personal' ? x.owner_id === user.id : x.assignee_id === user.id));
  const p = dayProgress(mine, t); const h = new Date().getHours();
  return <div><div className="text-lg font-semibold">{h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}</div>
    <div className="text-sm text-muted">{fmtDate(t, 'EEEE d MMMM yyyy')}</div>
    <Progress value={p.percent} className="mt-3" /><div className="mt-1 text-xs text-muted">{p.completed} of {p.total} tasks done today · {p.remaining} remaining</div></div>;
}
function Top3W() {
  const tasks = useRows<Task>('tasks'); const { user } = useMe(); const router = useRouter();
  const list = topThree((tasks ?? []).filter((x) => x.owner_id === user.id || x.assignee_id === user.id), today());
  return list.length ? <div className="space-y-2">{list.map((x) => <TaskCard key={x.id} t={x} onOpen={open(router)} compact />)}</div> : <p className="muted">Star up to 3 tasks as today&apos;s priorities in My Tasks.</p>;
}
function MyDayW() {
  const tasks = useRows<Task>('tasks'); const { user } = useMe(); const router = useRouter();
  const list = filterView((tasks ?? []).filter((x) => !x.parent_task_id), 'my_day', today(), user.id).slice(0, 8);
  return list.length ? <div className="space-y-2">{list.map((x) => <TaskCard key={x.id} t={x} onOpen={open(router)} compact />)}<Link href="/tasks" className="text-xs text-blue">All tasks</Link></div> : <p className="muted">Nothing planned for today.</p>;
}
function ScheduleW() {
  const t = today(); const items = useCalendarItems(t, t);
  if (!items) return null;
  return items.length ? <ul className="space-y-1.5">{items.map((i) => <li key={i.key} className="flex items-center gap-2 text-sm"><span className="w-12 text-xs text-muted">{i.time ?? 'All day'}</span><i className="h-2 w-2 rounded-full" style={{ background: i.color }} />
    {i.href ? <Link href={i.href} className={cx('truncate', i.done && 'line-through text-muted')}>{i.title}</Link> : <span className="truncate">{i.title}</span>}</li>)}</ul> : <p className="muted">Your calendar is clear today.</p>;
}
function HabitsW() {
  const habits = useRows<Habit>('habits'); const logs = useRows<HabitLog>('habit_logs'); const log = useLog(); const t = today();
  const list = habitsForDay((habits ?? []).filter((h) => !h.is_archived), logs ?? [], t);
  if (!list.length) return <p className="muted">No habits scheduled today. <Link href="/habits" className="text-blue">Add habits</Link></p>;
  return <div><Progress value={(list.filter((x) => x.done).length / list.length) * 100} className="mb-2" /><ul className="space-y-1">{list.map(({ habit: h, value, done }) => <li key={h.id} className="flex items-center gap-2 text-sm">
    {h.habit_type === 'boolean' ? <button aria-label={`Toggle ${h.name}`} onClick={() => log(h, t, done ? 0 : 1)} className={cx('flex h-5 w-5 items-center justify-center rounded-md border border-border', done && 'bg-green')}>{done && <Check size={12} />}</button>
      : <span className={cx('w-5 text-center text-xs', done ? 'text-green' : 'text-muted')}>{done ? '✓' : '•'}</span>}
    <span className={cx('flex-1', done && 'text-muted line-through')}>{h.name}</span>{h.habit_type !== 'boolean' && <span className="text-xs text-muted">{value}/{Number(h.target_value)} {h.unit}</span>}</li>)}</ul></div>;
}
function MoodW() {
  const moods = useRows<Row<'mood_logs'>>('mood_logs'); const { user } = useApp(); const set = useSetMood(); const t = today();
  const cur = (moods ?? []).find((m) => m.id === moodLogId(user.id, t));
  return <div><div className="mb-2 text-sm text-muted">How are you today?</div><div className="grid grid-cols-5 gap-1.5">{MOODS.map((m) => <button key={m} onClick={() => set(t, m, cur?.note ?? null)} title={MOOD_LABEL[m]}
    className={cx('rounded-lg border-2 py-2 text-[10px] font-medium text-[#1b1b1b]', cur?.mood === m ? 'border-text' : 'border-transparent')} style={{ background: MOOD_COLOR[m] }}>{MOOD_LABEL[m]}</button>)}</div>
    <Link href="/pixels" className="mt-2 inline-block text-xs text-blue">Year in Pixels</Link></div>;
}
function OverdueW() {
  const tasks = useRows<Task>('tasks'); const { user } = useMe(); const t = today();
  const list = (tasks ?? []).filter((x) => isOverdue(x, t) && (x.workspace === 'personal' ? x.owner_id === user.id : x.assignee_id === user.id || (!x.assignee_id && x.owner_id === user.id))).sort((a, b) => a.due_date!.localeCompare(b.due_date!));
  return list.length ? <ul className="space-y-1 text-sm">{list.slice(0, 6).map((x) => <li key={x.id}><Link href={`/tasks?ws=${x.workspace}&open=${x.id}`} className="flex justify-between gap-2"><span className="truncate">{x.title}</span><span className="text-xs text-coral">{fmtDate(x.due_date, 'd MMM')}</span></Link></li>)}
    {list.length > 6 && <li><Link href="/tasks?view=overdue" className="text-xs text-blue">+{list.length - 6} more</Link></li>}</ul> : <p className="muted">Nothing overdue. 🎉</p>;
}
function ApprovalsW() {
  const reqs = useRows<Row<'npd_approval_requests'>>('npd_approval_requests'); const { user, myDepartmentIds, role } = useMe();
  const mine = (reqs ?? []).filter((r) => r.status === 'pending' && (r.approver_id === user.id || (!r.approver_id && ((r.department_id && myDepartmentIds.includes(r.department_id)) || role === 'owner' || role === 'manager'))));
  return mine.length ? <ul className="space-y-1 text-sm">{mine.slice(0, 6).map((r) => <li key={r.id}><Link href="/npd/approvals" className="flex justify-between gap-2"><span className="truncate">{r.title}</span>{r.due_at && <span className={cx('text-xs', r.due_at < new Date().toISOString() ? 'text-coral' : 'text-muted')}>{fmtDateTime(r.due_at)}</span>}</Link></li>)}</ul> : <p className="muted">No approvals waiting.</p>;
}
function MeetingsW() {
  const ms = useRows<Row<'meetings'>>('meetings'); const now = new Date().toISOString();
  const list = (ms ?? []).filter((m) => m.status !== 'cancelled' && (m.ends_at ?? m.starts_at) >= now).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 5);
  return list.length ? <ul className="space-y-1 text-sm">{list.map((m) => <li key={m.id}><Link href={`/meetings?open=${m.id}`} className="flex justify-between gap-2"><span className="truncate">{m.title}</span><span className="text-xs text-muted">{fmtDateTime(m.starts_at)}</span></Link></li>)}</ul> : <p className="muted">No upcoming meetings.</p>;
}
function GoalsW() {
  const goals = useRows<Goal>('goals'); const ms = useRows<GoalMilestone>('goal_milestones'); const t = today();
  const list = (goals ?? []).filter((g) => g.status === 'active' || g.status === 'not_started').slice(0, 5);
  return list.length ? <ul className="space-y-2">{list.map((g) => { const h = goalHealth(g, t, ms ?? []); return <li key={g.id}><Link href={`/goals?open=${g.id}`} className="block text-sm"><div className="flex justify-between"><span className="truncate">{g.title}</span>
    <span className={cx('text-xs', h === 'overdue' || h === 'behind' ? 'text-coral' : 'text-muted')}>{goalProgress(g, ms ?? [])}%</span></div><Progress value={goalProgress(g, ms ?? [])} className="mt-1" /></Link></li>; })}</ul> : <p className="muted">No active goals.</p>;
}
function DatesW() {
  const ds = useRows<Row<'important_dates'>>('important_dates');
  const list = upcomingDates(ds ?? [], today(), 30).slice(0, 5);
  return list.length ? <ul className="space-y-1 text-sm">{list.map(({ item, next, daysUntil, turning }) => <li key={item.id} className="flex justify-between gap-2"><span className="truncate">{item.name}{turning ? ` (${turning})` : ''}</span><Badge color={daysUntil <= 7 ? '#F4A261' : undefined}>{daysUntil === 0 ? 'Today' : `${fmtDate(next, 'd MMM')} · ${daysUntil}d`}</Badge></li>)}</ul> : <p className="muted">Nothing in the next 30 days.</p>;
}
function FinanceW() {
  const txns = useRows<Transaction>('transactions'); const s = monthSummary(txns ?? [], `${today().slice(0, 7)}-01`);
  return s.length ? <div className="space-y-2">{s.map((x) => <div key={x.currency} className="text-sm"><div className="text-xs text-muted">{x.currency}</div>
    <div className="flex justify-between"><span className="text-green">+{money(x.income, x.currency)}</span><span className="text-coral">−{money(x.expenses, x.currency)}</span><b>{money(x.net, x.currency)}</b></div></div>)}</div> : <p className="muted">No transactions this month. <Link href="/finance" className="text-blue">Add one</Link></p>;
}
function FitnessW() {
  const acts = useRows<Row<'activities'>>('activities'); const tot = activityTotals(acts ?? [], toDateKey(startOfWeek(new Date(), { weekStartsOn: 1 })), today());
  return <div className="grid grid-cols-3 gap-2 text-center"><div><div className="text-lg font-semibold">{tot.sessions}</div><div className="text-xs text-muted">sessions</div></div><div><div className="text-lg font-semibold">{tot.minutes}</div><div className="text-xs text-muted">minutes</div></div><div><div className="text-lg font-semibold">{tot.distanceKm}</div><div className="text-xs text-muted">km</div></div></div>;
}
function ReadingW() {
  const books = useRows<Row<'books'>>('books'); const list = (books ?? []).filter((b) => b.status === 'reading').slice(0, 3);
  return list.length ? <ul className="space-y-2">{list.map((b) => <li key={b.id} className="text-sm"><div className="flex justify-between"><span className="truncate">{b.title}</span><span className="text-xs text-muted">{bookProgress(b)}%</span></div><Progress value={bookProgress(b)} className="mt-1" /></li>)}</ul> : <p className="muted">Not reading anything. <Link href="/reading" className="text-blue">Pick a book</Link></p>;
}

const RENDER: Record<WidgetId, () => React.ReactNode> = {
  today: TodayW, top3: Top3W, my_day: MyDayW, schedule: ScheduleW, habits: HabitsW, mood: MoodW, overdue: OverdueW, approvals: ApprovalsW,
  meetings: MeetingsW, goals: GoalsW, dates: DatesW, finance: FinanceW, fitness: FitnessW, reading: ReadingW,
};
export function Widget({ id }: { id: WidgetId }) {
  const C = RENDER[id];
  return <Card title={id === 'today' ? undefined : WIDGETS[id].title} className={cx(WIDE.includes(id) && 'md:col-span-2')}><div data-testid={`widget-${id}`}><C /></div></Card>;
}
