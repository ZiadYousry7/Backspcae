// Reading, fitness, mood/Year-in-Pixels, important dates, travel helpers.
import { addDays, eachDayOfInterval, endOfYear, getISOWeek, startOfYear } from 'date-fns';
import { MOOD_SCORE, MOODS, type Mood } from './constants';
import { nextAnnualOccurrence, parseDateKey, toDateKey } from './dates';

// ------------------------------- Reading ------------------------------
export interface BookLike { id: string; status: string; total_pages: number | null; current_page: number; completed_on: string | null; deleted_at?: string | null }
export interface SessionLike { book_id: string; session_date: string; pages_read: number; minutes?: number | null; deleted_at?: string | null }

export const bookProgress = (b: BookLike) =>
  b.status === 'completed' ? 100 : b.total_pages ? Math.min(100, Math.round((b.current_page / b.total_pages) * 100)) : 0;

export function readingStats(books: BookLike[], sessions: SessionLike[], year: number, on: string) {
  const s = sessions.filter((x) => !x.deleted_at);
  const yearKey = String(year);
  const pagesYear = s.filter((x) => x.session_date.startsWith(yearKey)).reduce((a, x) => a + x.pages_read, 0);
  const days = new Set(s.filter((x) => x.pages_read > 0).map((x) => x.session_date));
  let streak = 0;
  let d = parseDateKey(on);
  if (!days.has(on)) d = addDays(d, -1); // today not yet read doesn't break streak
  while (days.has(toDateKey(d))) { streak++; d = addDays(d, -1); }
  return {
    booksCompletedYear: books.filter((b) => !b.deleted_at && b.status === 'completed' && b.completed_on?.startsWith(yearKey)).length,
    pagesYear,
    pagesToday: s.filter((x) => x.session_date === on).reduce((a, x) => a + x.pages_read, 0),
    streak,
    currentlyReading: books.filter((b) => !b.deleted_at && b.status === 'reading').length,
  };
}

// ------------------------------- Fitness ------------------------------
export interface ActivityLike { activity_type: string; activity_date: string; duration_min: number; distance_m: number | null; steps: number | null; calories: number | null; deleted_at?: string | null }

export function activityTotals(list: ActivityLike[], from: string, to: string) {
  const a = list.filter((x) => !x.deleted_at && x.activity_date >= from && x.activity_date <= to);
  return {
    sessions: a.length,
    minutes: a.reduce((s, x) => s + x.duration_min, 0),
    distanceKm: Math.round(a.reduce((s, x) => s + (x.distance_m ?? 0), 0) / 100) / 10,
    steps: a.reduce((s, x) => s + (x.steps ?? 0), 0),
    calories: a.reduce((s, x) => s + (x.calories ?? 0), 0),
  };
}

export function personalRecords(list: ActivityLike[]) {
  const live = list.filter((x) => !x.deleted_at);
  const best = <K extends keyof ActivityLike>(type: string, key: K) =>
    live.filter((x) => x.activity_type === type && x[key] != null).sort((a, b) => Number(b[key]) - Number(a[key]))[0];
  const pace = (type: string) => live.filter((x) => x.activity_type === type && (x.distance_m ?? 0) >= 1000)
    .map((x) => ({ x, paceMinPerKm: x.duration_min / ((x.distance_m ?? 1) / 1000) }))
    .sort((a, b) => a.paceMinPerKm - b.paceMinPerKm)[0];
  return {
    longestWalkM: best('walking', 'distance_m')?.distance_m ?? 0,
    longestRunM: best('running', 'distance_m')?.distance_m ?? 0,
    longestRideM: best('cycling', 'distance_m')?.distance_m ?? 0,
    mostSteps: Math.max(0, ...live.map((x) => x.steps ?? 0)),
    fastestRunPace: pace('running')?.paceMinPerKm ?? null,
  };
}

export function weeklySeries(list: ActivityLike[], from: string, to: string) {
  const out = new Map<number, { week: number; minutes: number; distanceKm: number }>();
  for (const x of list.filter((a) => !a.deleted_at && a.activity_date >= from && a.activity_date <= to)) {
    const w = getISOWeek(parseDateKey(x.activity_date));
    const cur = out.get(w) ?? { week: w, minutes: 0, distanceKm: 0 };
    cur.minutes += x.duration_min; cur.distanceKm += (x.distance_m ?? 0) / 1000;
    out.set(w, cur);
  }
  return [...out.values()].sort((a, b) => a.week - b.week).map((w) => ({ ...w, distanceKm: Math.round(w.distanceKm * 10) / 10 }));
}

// ------------------------- Mood / Year in Pixels ------------------------
export interface MoodLike { log_date: string; mood: Mood | string; note?: string | null; deleted_at?: string | null }

export function yearPixels(logs: MoodLike[], year: number) {
  const map = new Map(logs.filter((l) => !l.deleted_at && l.log_date.startsWith(String(year))).map((l) => [l.log_date, l]));
  return eachDayOfInterval({ start: startOfYear(new Date(year, 0, 1)), end: endOfYear(new Date(year, 0, 1)) }).map((d) => {
    const key = toDateKey(d);
    const l = map.get(key);
    return { date: key, month: d.getMonth(), day: d.getDate(), mood: (l?.mood as Mood) ?? null, note: l?.note ?? null };
  });
}

export function moodDistribution(logs: MoodLike[], prefix: string) {
  const counts = Object.fromEntries(MOODS.map((m) => [m, 0])) as Record<Mood, number>;
  const scoped = logs.filter((l) => !l.deleted_at && l.log_date.startsWith(prefix));
  for (const l of scoped) if (l.mood in counts) counts[l.mood as Mood]++;
  const avg = scoped.length ? scoped.reduce((s, l) => s + (MOOD_SCORE[l.mood as Mood] ?? 0), 0) / scoped.length : null;
  return { counts, logged: scoped.length, average: avg === null ? null : Math.round(avg * 100) / 100 };
}

export function monthlyMoodTrend(logs: MoodLike[], year: number) {
  return Array.from({ length: 12 }, (_, i) => {
    const prefix = `${year}-${String(i + 1).padStart(2, '0')}`;
    return { month: prefix, ...moodDistribution(logs, prefix) };
  });
}

// --------------------------- Important dates ---------------------------
export interface DateLike { id: string; name: string; event_date: string; date_type: string; year_known: boolean; deleted_at?: string | null }
export function upcomingDates<T extends DateLike>(list: T[], on: string, withinDays = 60) {
  return list.filter((d) => !d.deleted_at).map((d) => {
    const n = nextAnnualOccurrence(d.event_date, on);
    return { item: d, next: n.date, daysUntil: n.daysUntil, turning: d.year_known ? n.yearsSince : null };
  }).filter((x) => x.daysUntil <= withinDays).sort((a, b) => a.daysUntil - b.daysUntil);
}

// -------------------------------- Travel --------------------------------
export function tripPhase(t: { start_date: string; end_date: string }, on: string): 'upcoming' | 'current' | 'past' {
  return on < t.start_date ? 'upcoming' : on > t.end_date ? 'past' : 'current';
}
