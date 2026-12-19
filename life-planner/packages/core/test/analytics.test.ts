import { describe, expect, it } from 'vitest';
import { groupTasks, npdPipeline, taskMetrics, weeklyThroughput, type TaskLike } from '../src';

const base = { title: 't', priority: 'medium', workspace: 'work', start_date: null, start_time: null, duration_min: 60, assignee_id: null } as const;
const T = (o: Partial<TaskLike> & { id: string }): TaskLike => ({ ...base, status: 'todo', due_date: null, ...o });

describe('analytics', () => {
  const on = '2026-12-19';
  const tasks = [
    T({ id: '1', status: 'completed', due_date: '2026-12-10', created_at: '2026-12-01T08:00:00Z', completed_at: '2026-12-09T08:00:00Z', assignee_id: 'a' }),
    T({ id: '2', status: 'completed', due_date: '2026-12-10', created_at: '2026-12-05T08:00:00Z', completed_at: '2026-12-12T08:00:00Z', assignee_id: 'a' }),
    T({ id: '3', status: 'in_progress', due_date: '2026-12-15', created_at: '2026-12-05T08:00:00Z', assignee_id: 'b' }),
    T({ id: '4', status: 'todo', due_date: '2026-12-22', created_at: '2026-12-18T08:00:00Z', assignee_id: 'b' }),
    T({ id: '5', status: 'cancelled', due_date: '2026-12-01' }),
    T({ id: '6', status: 'todo', due_date: '2026-12-01', deleted_at: '2026-12-02T00:00:00Z' }),
  ];
  it('computes counts, completion, on-time and cycle time', () => {
    const m = taskMetrics(tasks, on, '2026-12-01', on);
    expect(m).toMatchObject({ total: 4, open: 2, overdue: 1, dueThisWeek: 1, completedInRange: 2, createdInRange: 4 });
    expect(m.completionRate).toBe(67); // 3 due so far, 2 done
    expect(m.onTimeRate).toBe(50);
    expect(m.avgCycleDays).toBe(7.5);
  });
  it('returns null rates when there is nothing to measure', () => {
    const m = taskMetrics([], on, '2026-12-01', on);
    expect(m.completionRate).toBeNull(); expect(m.onTimeRate).toBeNull(); expect(m.avgCycleDays).toBeNull();
  });
  it('groups by assignee with overdue first', () => {
    const g = groupTasks(tasks, (t) => [t.assignee_id], on);
    expect(g[0]).toMatchObject({ key: 'b', open: 2, overdue: 1, plannedMin: 120 });
    expect(g[1]).toMatchObject({ key: 'a', completed: 2, open: 0 });
  });
  it('weekly throughput buckets by Monday weeks', () => {
    const w = weeklyThroughput(tasks, '2026-12-07', on);
    expect(w.map((x) => x.week)).toEqual(['2026-12-07', '2026-12-14']);
    expect(w[0]).toMatchObject({ completed: 2 });
  });
  it('npd pipeline counts stages and delays', () => {
    const p = npdPipeline([{ id: 'x', stage: 3, status: 'active' }, { id: 'y', stage: 3, status: 'active' }, { id: 'z', stage: 10, status: 'launched' }],
      [{ project_id: 'x', stage: 3, planned_end: '2026-12-01', actual_end: null }, { project_id: 'y', stage: 3, planned_end: '2027-01-01', actual_end: null }], on);
    expect(p.byStage[2]!.count).toBe(2); expect(p.delayedIds).toEqual(['x']); expect(p.launched).toBe(1);
  });
});

import { nextOccurrence } from '../src';
describe('recurring tasks', () => {
  it('creates the next weekly occurrence with dates shifted together', () => {
    const r = nextOccurrence(T({ id: 'r', status: 'completed', start_date: '2026-12-14', due_date: '2026-12-16', recurrence: { freq: 'weekly', interval: 1 }, actual_min: 30 } as never));
    expect(r?.next).toBe('2026-12-23');
    expect(r?.values).toMatchObject({ status: 'todo', start_date: '2026-12-21', due_date: '2026-12-23', actual_min: null });
    expect(r?.values).not.toHaveProperty('id');
  });
  it('returns null without a rule or a date', () => {
    expect(nextOccurrence(T({ id: 'x', due_date: '2026-12-16' }))).toBeNull();
    expect(nextOccurrence(T({ id: 'y', recurrence: { freq: 'daily' } } as never))).toBeNull();
  });
});
