import { describe, expect, it } from 'vitest';
import { calendarItems, toICS } from '../src';

const ev = (o: Record<string, unknown>) => ({ id: 'e1', title: 'Gym', all_day: false, category: 'health', color: null, ends_at: null, recurrence: null, ...o }) as never;

describe('calendarItems', () => {
  it('expands weekly events, annual dates, multi-day trips and due tasks in range', () => {
    const items = calendarItems({
      events: [ev({ starts_at: new Date(2026, 11, 1, 7, 0).toISOString(), ends_at: new Date(2026, 11, 1, 8, 0).toISOString(), recurrence: { freq: 'weekly', interval: 1 } })],
      tasks: [{ id: 't1', title: 'Report', status: 'todo', workspace: 'work', due_date: '2026-12-16', start_date: null, start_time: null, parent_task_id: null, color: null, duration_min: null } as never],
      meetings: [], dates: [{ id: 'd1', name: 'Mom', date_type: 'birthday', event_date: '1960-12-17', year_known: true } as never],
      trips: [{ id: 'tr', title: 'Alex', start_date: '2026-12-18', end_date: '2026-12-21' } as never],
    }, '2026-12-14', '2026-12-20');
    expect(items.filter((i) => i.kind === 'event').map((i) => [i.date, i.time, i.endTime])).toEqual([['2026-12-15', '07:00', '08:00']]);
    expect(items.find((i) => i.kind === 'date')).toMatchObject({ date: '2026-12-17', title: '🎂 Mom (66)' });
    expect(items.filter((i) => i.kind === 'trip').map((i) => i.date)).toEqual(['2026-12-18', '2026-12-19', '2026-12-20']);
    expect(items.find((i) => i.kind === 'task')).toMatchObject({ date: '2026-12-16', title: 'Due: Report', workspace: 'work' });
    expect(toICS(items)).toContain('DTSTART:20261215T070000');
  });
});
