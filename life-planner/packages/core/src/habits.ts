import { addDays, endOfMonth, getDay, startOfMonth, startOfWeek } from 'date-fns';
import { v5 as uuidv5 } from 'uuid';
import { dateRange, parseDateKey, toDateKey } from './dates';

export interface HabitLike {
  id: string;
  habit_type: string;
  target_value: number;
  frequency: string;            // daily | weekly | monthly | custom
  schedule_days: number[];      // weekdays for daily/custom
  times_per_period: number;     // for weekly/monthly
  start_date: string;
  is_archived?: boolean;
}
export interface HabitLogLike { habit_id: string; log_date: string; value: number; deleted_at?: string | null }

const NS = '6f1c1a2e-8d3b-4c8e-9a51-2d1f0c7e9b44';
/** Deterministic id so two offline devices logging the same day converge on one row. */
export const habitLogId = (habitId: string, date: string) => uuidv5(`${habitId}:${date}`, NS);
export const moodLogId = (userId: string, date: string) => uuidv5(`mood:${userId}:${date}`, NS);

export const isDone = (h: HabitLike, value: number | undefined) =>
  value !== undefined && (h.habit_type === 'boolean' ? value >= 1 : value >= Number(h.target_value));

/** Is the habit expected on this specific day? (daily/custom use weekdays; weekly/monthly are period-based) */
export function isScheduled(h: HabitLike, date: string): boolean {
  if (date < h.start_date || h.is_archived) return false;
  if (h.frequency === 'daily' || h.frequency === 'custom') return h.schedule_days.includes(getDay(parseDateKey(date)));
  return true;
}

function logMap(logs: HabitLogLike[], habitId: string) {
  const m = new Map<string, number>();
  for (const l of logs) if (l.habit_id === habitId && !l.deleted_at) m.set(l.log_date, Number(l.value));
  return m;
}

type Period = { key: string; from: string; to: string };
function periodOf(h: HabitLike, date: string, weekStartsOn: 0 | 1 | 6): Period {
  const d = parseDateKey(date);
  if (h.frequency === 'weekly') {
    const s = startOfWeek(d, { weekStartsOn });
    return { key: toDateKey(s), from: toDateKey(s), to: toDateKey(addDays(s, 6)) };
  }
  if (h.frequency === 'monthly') return { key: toDateKey(startOfMonth(d)), from: toDateKey(startOfMonth(d)), to: toDateKey(endOfMonth(d)) };
  return { key: date, from: date, to: date };
}

function periodMet(h: HabitLike, p: Period, m: Map<string, number>): boolean {
  if (h.frequency === 'weekly' || h.frequency === 'monthly') {
    const doneDays = dateRange(p.from, p.to).filter((d) => isDone(h, m.get(d))).length;
    return doneDays >= h.times_per_period;
  }
  return isDone(h, m.get(p.key));
}

export interface HabitStats { currentStreak: number; longestStreak: number; completionRate: number; scheduled: number; completed: number }

/**
 * Streaks count consecutive *scheduled* periods met. Unscheduled days never break a streak.
 * The current (still-open) period doesn't break the streak until it ends.
 */
export function habitStats(h: HabitLike, logs: HabitLogLike[], from: string, to: string, weekStartsOn: 0 | 1 | 6 = 6): HabitStats {
  const m = logMap(logs, h.id);
  const periods: Period[] = [];
  const seen = new Set<string>();
  for (const d of dateRange(h.start_date > from ? h.start_date : from, to)) {
    if (!isScheduled(h, d)) continue;
    const p = periodOf(h, d, weekStartsOn);
    if (!seen.has(p.key)) { seen.add(p.key); periods.push(p); }
  }
  let longest = 0, run = 0, completed = 0;
  const results = periods.map((p) => periodMet(h, p, m));
  results.forEach((ok) => { if (ok) { completed++; run++; longest = Math.max(longest, run); } else run = 0; });
  let current = 0;
  for (let i = results.length - 1; i >= 0; i--) {
    const isOpenPeriod = i === results.length - 1 && periods[i]!.to >= to;
    if (results[i]) current++;
    else if (isOpenPeriod) continue;
    else break;
  }
  const closed = results.length - (results.length && periods[results.length - 1]!.to >= to && !results[results.length - 1] ? 1 : 0);
  return { currentStreak: current, longestStreak: longest, completed, scheduled: results.length,
           completionRate: closed ? Math.round((completed / closed) * 100) : 0 };
}

/** Habits due today with done state, for the dashboard. */
export function habitsForDay<H extends HabitLike>(habits: H[], logs: HabitLogLike[], date: string) {
  return habits.filter((h) => isScheduled(h, date)).map((h) => {
    const value = logMap(logs, h.id).get(date);
    return { habit: h, value: value ?? 0, done: isDone(h, value) };
  });
}
