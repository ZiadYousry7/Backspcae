import {
  addDays, addMonths, addWeeks, addYears, differenceInCalendarDays, format, getDay, isAfter, isBefore, parseISO,
  startOfDay,
} from 'date-fns';

/** Local calendar date as YYYY-MM-DD (never via toISOString, which shifts by timezone). */
export const toDateKey = (d: Date): string => format(d, 'yyyy-MM-dd');
export const today = (): string => toDateKey(new Date());
export const parseDateKey = (s: string): Date => parseISO(s.length === 10 ? `${s}T00:00:00` : s);
export const daysBetween = (from: string, to: string) => differenceInCalendarDays(parseDateKey(to), parseDateKey(from));

export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  let d = parseDateKey(from);
  const end = parseDateKey(to);
  while (!isAfter(d, end)) { out.push(toDateKey(d)); d = addDays(d, 1); }
  return out;
}

/** Converts "HH:mm" or "HH:mm:ss" to minutes since midnight. */
export function timeToMinutes(t: string | null | undefined): number | null {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}
export const minutesToTime = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

// ----------------------------- Recurrence -----------------------------
export interface Recurrence {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval?: number;
  byweekday?: number[]; // 0 = Sunday
  until?: string | null;
  count?: number | null;
}

/** Expands occurrences of a recurring item starting at `start` within [from, to] (inclusive, date keys). */
export function expandRecurrence(start: string, rule: Recurrence | null | undefined, from: string, to: string, max = 500): string[] {
  const s = parseDateKey(start);
  const lo = parseDateKey(from);
  const hi = parseDateKey(to);
  if (!rule) return !isBefore(s, lo) && !isAfter(s, hi) ? [start] : [];
  const interval = Math.max(1, rule.interval ?? 1);
  const until = rule.until ? parseDateKey(rule.until) : null;
  const out: string[] = [];
  let produced = 0;
  const push = (d: Date) => {
    produced++;
    if (!isBefore(d, lo) && !isAfter(d, hi)) out.push(toDateKey(d));
  };
  if (rule.freq === 'weekly' && rule.byweekday?.length) {
    const days = [...new Set(rule.byweekday)].sort();
    let weekStart = addDays(s, -getDay(s));
    for (let i = 0; i < max * 2; i++) {
      for (const wd of days) {
        const d = addDays(weekStart, wd);
        if (isBefore(d, s)) continue;
        if ((until && isAfter(d, until)) || isAfter(d, hi) || (rule.count && produced >= rule.count)) return out;
        push(d);
      }
      weekStart = addWeeks(weekStart, interval);
    }
    return out;
  }
  const step = (d: Date, n: number) =>
    rule.freq === 'daily' ? addDays(d, n) : rule.freq === 'weekly' ? addWeeks(d, n) : rule.freq === 'monthly' ? addMonths(d, n) : addYears(d, n);
  for (let i = 0; i < max * 50; i++) {
    const d = step(s, i * interval);
    if ((until && isAfter(d, until)) || isAfter(d, hi) || (rule.count && produced >= rule.count)) break;
    push(d);
  }
  return out;
}

/** Next yearly occurrence of a date (birthdays), handling Feb 29 → Feb 28 in non-leap years. */
export function nextAnnualOccurrence(eventDate: string, from: string = today()): { date: string; daysUntil: number; yearsSince: number } {
  const e = parseDateKey(eventDate);
  const f = startOfDay(parseDateKey(from));
  const make = (year: number) => {
    const month = e.getMonth();
    let day = e.getDate();
    const last = new Date(year, month + 1, 0).getDate();
    if (day > last) day = last;
    return new Date(year, month, day);
  };
  let next = make(f.getFullYear());
  if (isBefore(next, f)) next = make(f.getFullYear() + 1);
  return { date: toDateKey(next), daysUntil: differenceInCalendarDays(next, f), yearsSince: next.getFullYear() - e.getFullYear() };
}
