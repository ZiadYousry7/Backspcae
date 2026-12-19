// Pure metric calculations shared by the executive dashboard, analytics and reports.
import { addDays } from 'date-fns';
import { parseDateKey, toDateKey } from './dates';
import { isOpen, isOverdue, type TaskLike } from './tasks';

const dayOf = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : null);

export interface TaskMetrics {
  total: number; open: number; overdue: number; dueThisWeek: number; blocked: number; underReview: number;
  completedInRange: number; createdInRange: number; completionRate: number | null; onTimeRate: number | null; avgCycleDays: number | null;
}

/** `from`..`to` (inclusive date keys) bound the "in range" figures; `on` is today. */
export function taskMetrics(tasks: TaskLike[], on: string, from: string, to: string): TaskMetrics {
  const live = tasks.filter((t) => !t.deleted_at && t.status !== 'cancelled');
  const weekEnd = toDateKey(addDays(parseDateKey(on), 7));
  const done = live.filter((t) => t.status === 'completed' && dayOf(t.completed_at) && dayOf(t.completed_at)! >= from && dayOf(t.completed_at)! <= to);
  const created = live.filter((t) => dayOf(t.created_at) && dayOf(t.created_at)! >= from && dayOf(t.created_at)! <= to);
  const withDue = done.filter((t) => t.due_date);
  const onTime = withDue.filter((t) => dayOf(t.completed_at)! <= t.due_date!);
  const cycles = done.filter((t) => t.created_at).map((t) => (new Date(t.completed_at!).getTime() - new Date(t.created_at!).getTime()) / 864e5);
  const dueInRange = live.filter((t) => t.due_date && t.due_date >= from && t.due_date <= to && t.due_date <= on);
  return {
    total: live.length,
    open: live.filter(isOpen).length,
    overdue: live.filter((t) => isOverdue(t, on)).length,
    dueThisWeek: live.filter((t) => isOpen(t) && t.due_date && t.due_date >= on && t.due_date <= weekEnd).length,
    blocked: live.filter((t) => t.status === 'blocked').length,
    underReview: live.filter((t) => t.status === 'under_review').length,
    completedInRange: done.length,
    createdInRange: created.length,
    completionRate: dueInRange.length ? Math.round((dueInRange.filter((t) => t.status === 'completed').length / dueInRange.length) * 100) : null,
    onTimeRate: withDue.length ? Math.round((onTime.length / withDue.length) * 100) : null,
    avgCycleDays: cycles.length ? Math.round((cycles.reduce((a, b) => a + b, 0) / cycles.length) * 10) / 10 : null,
  };
}

export interface GroupRow { key: string; open: number; overdue: number; completed: number; plannedMin: number }
/** Group tasks by any key (assignee, project, department …). A task may belong to several groups. */
export function groupTasks(tasks: TaskLike[], keys: (t: TaskLike) => (string | null | undefined)[], on: string): GroupRow[] {
  const m = new Map<string, GroupRow>();
  for (const t of tasks) {
    if (t.deleted_at || t.status === 'cancelled') continue;
    for (const k of new Set(keys(t).filter((x): x is string => !!x))) {
      const g = m.get(k) ?? { key: k, open: 0, overdue: 0, completed: 0, plannedMin: 0 };
      if (isOpen(t)) { g.open++; g.plannedMin += t.duration_min ?? 0; }
      if (isOverdue(t, on)) g.overdue++;
      if (t.status === 'completed') g.completed++;
      m.set(k, g);
    }
  }
  return [...m.values()].sort((a, b) => b.overdue - a.overdue || b.open - a.open);
}

/** Completed vs created per ISO week (Monday start) between from..to. */
export function weeklyThroughput(tasks: TaskLike[], from: string, to: string) {
  const weeks: { week: string; created: number; completed: number }[] = [];
  let d = parseDateKey(from);
  d = addDays(d, -((d.getDay() + 6) % 7));
  const end = parseDateKey(to);
  while (d <= end) {
    const a = toDateKey(d), b = toDateKey(addDays(d, 6));
    const inW = (k: string | null) => !!k && k >= a && k <= b;
    weeks.push({ week: a, created: tasks.filter((t) => !t.deleted_at && inW(dayOf(t.created_at))).length,
      completed: tasks.filter((t) => !t.deleted_at && t.status === 'completed' && inW(dayOf(t.completed_at))).length });
    d = addDays(d, 7);
  }
  return weeks;
}

export interface NpdLike { id: string; stage: number; status: string; deleted_at?: string | null }
export interface StagePlanLike { project_id: string; stage: number; planned_end: string | null; actual_end: string | null; deleted_at?: string | null }
/** Active NPD projects per stage + projects whose current stage is past its planned end. */
export function npdPipeline(projects: NpdLike[], plan: StagePlanLike[], on: string) {
  const live = projects.filter((p) => !p.deleted_at);
  const active = live.filter((p) => p.status === 'active');
  const byStage = Array.from({ length: 10 }, (_, i) => ({ stage: i + 1, count: active.filter((p) => p.stage === i + 1).length }));
  const delayed = active.filter((p) => plan.some((s) => !s.deleted_at && s.project_id === p.id && s.stage === p.stage && !s.actual_end && s.planned_end && s.planned_end < on));
  return {
    byStage, delayedIds: delayed.map((p) => p.id), active: active.length,
    onHold: live.filter((p) => p.status === 'on_hold').length, launched: live.filter((p) => p.status === 'launched').length,
    cancelled: live.filter((p) => p.status === 'cancelled').length,
  };
}
