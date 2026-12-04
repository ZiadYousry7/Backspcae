import { ScheduleExceptionType } from '../../database/entities';
import { checkEligibility, pickSchedule, validateScheduleDays } from './schedule-eligibility';

// 2026-12-06 is a Sunday (weekday 0). Cairo is UTC+2 in December.
const sched = (start = '09:00', end = '17:00', days = [0, 1, 2, 3, 4]) => ({
  status: 'ACTIVE', effectiveStart: '2026-01-01', effectiveEnd: null as string | null,
  days: days.map((day) => ({ day, start, end, breaks: [{ start: '13:00', end: '13:30' }] })),
});
const cairo = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+02:00`);

describe('schedule eligibility (Africa/Cairo)', () => {
  it('inside the window is eligible', () => expect(checkEligibility(sched(), [], cairo('2026-12-06', '10:00'), 30, 30).eligible).toBe(true));
  it('respects grace before start', () => {
    expect(checkEligibility(sched(), [], cairo('2026-12-06', '08:35'), 30, 30).eligible).toBe(true);
    expect(checkEligibility(sched(), [], cairo('2026-12-06', '08:20'), 30, 30)).toMatchObject({ eligible: false, reason: 'BEFORE_START' });
  });
  it('after end + grace is not eligible', () => expect(checkEligibility(sched(), [], cairo('2026-12-06', '17:45'), 30, 30)).toMatchObject({ eligible: false, reason: 'AFTER_END' }));
  it('non-working day (Friday)', () => expect(checkEligibility(sched(), [], cairo('2026-12-04', '10:00'), 30, 30)).toMatchObject({ eligible: false, reason: 'NOT_A_WORKING_DAY' }));
  it('no schedule', () => expect(checkEligibility(null, [], cairo('2026-12-06', '10:00'), 30, 30)).toMatchObject({ eligible: false, reason: 'NO_ACTIVE_SCHEDULE' }));
  it('holiday blocks', () => expect(checkEligibility(sched(), [{ type: ScheduleExceptionType.HOLIDAY, startTime: null, endTime: null, coordinatorId: null }], cairo('2026-12-06', '10:00'), 30, 30).reason).toBe('HOLIDAY'));
  it('day off blocks', () => expect(checkEligibility(sched(), [{ type: ScheduleExceptionType.DAY_OFF, startTime: null, endTime: null, coordinatorId: 'x' }], cairo('2026-12-06', '10:00'), 30, 30).reason).toBe('DAY_OFF'));
  it('custom hours replace the window', () => {
    const ex = [{ type: ScheduleExceptionType.CUSTOM_HOURS, startTime: '18:00', endTime: '22:00', coordinatorId: 'x' }];
    expect(checkEligibility(sched(), ex, cairo('2026-12-06', '10:00'), 0, 0).eligible).toBe(false);
    expect(checkEligibility(sched(), ex, cairo('2026-12-06', '19:00'), 0, 0).eligible).toBe(true);
  });
  it('approved exception extends the day (even on a day off in the schedule)', () => {
    const ex = [{ type: ScheduleExceptionType.APPROVED_EXCEPTION, startTime: '10:00', endTime: '14:00', coordinatorId: 'x' }];
    expect(checkEligibility(sched(), ex, cairo('2026-12-04', '11:00'), 0, 0).eligible).toBe(true);
  });
  it('reports breaks', () => expect(checkEligibility(sched(), [], cairo('2026-12-06', '13:10'), 0, 0).duringBreak).toBe(true));
  it('evaluates in Cairo time, not UTC (07:30 UTC = 09:30 Cairo)', () => expect(checkEligibility(sched(), [], new Date('2026-12-06T07:30:00Z'), 0, 0).eligible).toBe(true));
  it('later effective schedule overrides (temporary schedule)', () => {
    const a = { ...sched(), effectiveStart: '2026-01-01', id: 'a' };
    const b = { ...sched('12:00', '20:00'), effectiveStart: '2026-12-01', effectiveEnd: '2026-12-10', id: 'b' };
    expect(pickSchedule([a, b], '2026-12-06')!.id).toBe('b');
    expect(pickSchedule([a, b], '2026-12-15')!.id).toBe('a');
  });
  it('validates schedule definitions', () => {
    expect(validateScheduleDays([{ day: 0, start: '17:00', end: '09:00' } as any]).length).toBeGreaterThan(0);
    expect(validateScheduleDays([{ day: 0, start: '09:00', end: '12:00' }, { day: 0, start: '11:00', end: '15:00' }] as any).length).toBeGreaterThan(0);
    expect(validateScheduleDays([{ day: 0, start: '09:00', end: '17:00' }] as any)).toEqual([]);
  });
});
