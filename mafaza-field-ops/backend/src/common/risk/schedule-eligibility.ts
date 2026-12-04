import { ScheduleDay, ScheduleException, ScheduleExceptionType } from '../../database/entities';
import { localParts, toMinutes } from '../time';

export interface EligibilityResult {
  eligible: boolean;
  reason?: 'NO_ACTIVE_SCHEDULE' | 'NOT_A_WORKING_DAY' | 'HOLIDAY' | 'DAY_OFF' | 'BEFORE_START' | 'AFTER_END';
  window?: { start: string; end: string };
  duringBreak?: boolean;
}

export interface ScheduleLike { days: ScheduleDay[]; effectiveStart: string; effectiveEnd: string | null; status: string }

/** Picks the schedule effective on a local date: latest effectiveStart wins (temporary overrides). */
export function pickSchedule<T extends ScheduleLike>(schedules: T[], date: string): T | null {
  const eff = schedules
    .filter((s) => s.status === 'ACTIVE' && s.effectiveStart <= date && (!s.effectiveEnd || s.effectiveEnd >= date))
    .sort((a, b) => (a.effectiveStart < b.effectiveStart ? 1 : -1));
  return eff[0] ?? null;
}

/**
 * Pure schedule eligibility check evaluated in Africa/Cairo local time.
 * Exceptions: HOLIDAY / DAY_OFF block, CUSTOM_HOURS replace the window, APPROVED_EXCEPTION extends it.
 */
export function checkEligibility(
  schedule: ScheduleLike | null,
  exceptions: Pick<ScheduleException, 'type' | 'startTime' | 'endTime' | 'coordinatorId'>[],
  at: Date,
  graceBeforeMin: number,
  graceAfterMin: number,
): EligibilityResult {
  const lp = localParts(at);
  const holiday = exceptions.find((e) => e.type === ScheduleExceptionType.HOLIDAY);
  if (holiday) return { eligible: false, reason: 'HOLIDAY' };
  const off = exceptions.find((e) => e.type === ScheduleExceptionType.DAY_OFF);
  if (off) return { eligible: false, reason: 'DAY_OFF' };

  let windows: { start: string; end: string; breaks?: { start: string; end: string }[] }[] = [];
  const custom = exceptions.find((e) => e.type === ScheduleExceptionType.CUSTOM_HOURS && e.startTime && e.endTime);
  if (custom) windows = [{ start: custom.startTime!, end: custom.endTime! }];
  else if (schedule) windows = schedule.days.filter((d) => d.day === lp.weekday);
  for (const e of exceptions.filter((x) => x.type === ScheduleExceptionType.APPROVED_EXCEPTION && x.startTime && x.endTime)) {
    windows.push({ start: e.startTime!, end: e.endTime! });
  }
  if (!schedule && windows.length === 0) return { eligible: false, reason: 'NO_ACTIVE_SCHEDULE' };
  if (windows.length === 0) return { eligible: false, reason: 'NOT_A_WORKING_DAY' };

  let before = false;
  for (const w of windows) {
    const s = toMinutes(w.start) - graceBeforeMin;
    const e = toMinutes(w.end) + graceAfterMin;
    if (lp.minutes >= s && lp.minutes <= e) {
      const duringBreak = (w.breaks ?? []).some((b) => lp.minutes >= toMinutes(b.start) && lp.minutes < toMinutes(b.end));
      return { eligible: true, window: { start: w.start, end: w.end }, duringBreak };
    }
    if (lp.minutes < s) before = true;
  }
  return { eligible: false, reason: before ? 'BEFORE_START' : 'AFTER_END', window: { start: windows[0].start, end: windows[0].end } };
}

/** Validates a schedule definition (times, overlapping windows / breaks). Returns error messages. */
export function validateScheduleDays(days: ScheduleDay[]): string[] {
  const errs: string[] = [];
  const re = /^([01]\d|2[0-3]):[0-5]\d$/;
  const byDay = new Map<number, ScheduleDay[]>();
  for (const d of days) {
    if (!Number.isInteger(d.day) || d.day < 0 || d.day > 6) errs.push(`invalid day ${d.day}`);
    if (!re.test(d.start) || !re.test(d.end)) { errs.push(`invalid time on day ${d.day}`); continue; }
    if (toMinutes(d.start) >= toMinutes(d.end)) errs.push(`start must be before end on day ${d.day}`);
    for (const b of d.breaks ?? []) {
      if (!re.test(b.start) || !re.test(b.end) || toMinutes(b.start) >= toMinutes(b.end)) errs.push(`invalid break on day ${d.day}`);
      else if (toMinutes(b.start) < toMinutes(d.start) || toMinutes(b.end) > toMinutes(d.end)) errs.push(`break outside working hours on day ${d.day}`);
    }
    byDay.set(d.day, [...(byDay.get(d.day) ?? []), d]);
  }
  for (const [day, list] of byDay) {
    const sorted = [...list].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
    for (let k = 1; k < sorted.length; k++) if (toMinutes(sorted[k].start) < toMinutes(sorted[k - 1].end)) errs.push(`overlapping windows on day ${day}`);
  }
  return errs;
}
