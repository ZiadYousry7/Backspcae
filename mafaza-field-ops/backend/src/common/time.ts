/** Time helpers. All storage is UTC; business rules are evaluated in Africa/Cairo local time. */
export const BUSINESS_TZ = process.env.APP_TIMEZONE ?? 'Africa/Cairo';

export interface LocalParts { date: string; time: string; minutes: number; weekday: number; }

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'short',
});
const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function localParts(d: Date): LocalParts {
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  const time = `${p.hour}:${p.minute}`;
  return { date: `${p.year}-${p.month}-${p.day}`, time, minutes: toMinutes(time), weekday: WD[p.weekday as string] };
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((x) => parseInt(x, 10));
  return h * 60 + m;
}

export function localDate(d: Date = new Date()): string {
  return localParts(d).date;
}

/** Offset of BUSINESS_TZ from UTC (minutes) at instant d. */
function tzOffsetMinutes(d: Date): number {
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - d.getTime()) / 60000);
}

/** Converts a Cairo local date + HH:mm into a UTC Date (DST-aware). */
export function localToUtc(date: string, hhmm: string): Date {
  const [y, mo, da] = date.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const guess = new Date(Date.UTC(y, mo - 1, da, h, mi));
  const off = tzOffsetMinutes(guess);
  const res = new Date(guess.getTime() - off * 60000);
  const off2 = tzOffsetMinutes(res);
  return off2 === off ? res : new Date(guess.getTime() - off2 * 60000);
}

export function startOfLocalDayUtc(date: string): Date { return localToUtc(date, '00:00'); }
export function endOfLocalDayUtc(date: string): Date { return new Date(localToUtc(addDays(date, 1), '00:00').getTime() - 1); }

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function formatLocal(d: Date | string | null | undefined): string {
  if (!d) return '';
  const p = localParts(new Date(d));
  return `${p.date} ${p.time}`;
}
