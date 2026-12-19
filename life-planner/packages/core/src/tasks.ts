import { addDays } from 'date-fns';
import { OPEN_TASK_STATUSES, PRIORITY_RANK, type Priority, type TaskStatus } from './constants';
import { expandRecurrence, parseDateKey, timeToMinutes, toDateKey, type Recurrence } from './dates';

/** Minimal task shape used by the rules (works for local rows and server rows). */
export interface TaskLike {
  id: string;
  title: string;
  status: TaskStatus | string;
  priority: Priority | string;
  workspace: 'personal' | 'work' | string;
  due_date: string | null;
  start_date: string | null;
  start_time: string | null;
  duration_min: number | null;
  actual_min?: number | null;
  assignee_id: string | null;
  owner_id?: string;
  project_id?: string | null;
  category_id?: string | null;
  top_priority_on?: string | null;
  completed_at?: string | null;
  updated_at?: string;
  created_at?: string;
  deleted_at?: string | null;
}

export const isOpen = (t: TaskLike) => (OPEN_TASK_STATUSES as readonly string[]).includes(t.status) && !t.deleted_at;
export const isOverdue = (t: TaskLike, on: string) => isOpen(t) && !!t.due_date && t.due_date < on;
/** The day a task "happens": scheduled start date, else due date. */
export const plannedDay = (t: TaskLike) => t.start_date ?? t.due_date;

export type TaskView = 'my_day' | 'upcoming' | 'overdue' | 'all' | 'completed';

export function filterView<T extends TaskLike>(tasks: T[], view: TaskView, on: string, userId?: string): T[] {
  const live = tasks.filter((t) => !t.deleted_at);
  const mine = (t: T) => !userId || t.workspace === 'personal' || t.assignee_id === userId || (!t.assignee_id && t.owner_id === userId);
  switch (view) {
    case 'my_day':
      return live.filter((t) => isOpen(t) && mine(t) && (plannedDay(t) === on || t.top_priority_on === on || isOverdue(t, on)));
    case 'upcoming':
      return live.filter((t) => isOpen(t) && !!plannedDay(t) && plannedDay(t)! > on);
    case 'overdue':
      return live.filter((t) => isOverdue(t, on));
    case 'completed':
      return live.filter((t) => t.status === 'completed');
    default:
      return live;
  }
}

export type TaskSort = 'priority' | 'deadline' | 'created' | 'project' | 'category' | 'assignee';
export function sortTasks<T extends TaskLike>(tasks: T[], by: TaskSort): T[] {
  const cmpStr = (a?: string | null, b?: string | null) => (a ?? '\uffff').localeCompare(b ?? '\uffff');
  const rank = (p: string) => PRIORITY_RANK[p as Priority] ?? 9;
  return [...tasks].sort((a, b) => {
    switch (by) {
      case 'priority': return rank(a.priority) - rank(b.priority) || cmpStr(a.due_date, b.due_date);
      case 'deadline': return cmpStr(a.due_date, b.due_date) || rank(a.priority) - rank(b.priority);
      case 'created': return cmpStr(b.created_at, a.created_at);
      case 'project': return cmpStr(a.project_id, b.project_id);
      case 'category': return cmpStr(a.category_id, b.category_id);
      case 'assignee': return cmpStr(a.assignee_id, b.assignee_id);
    }
  });
}

/** Top-3 priorities for a day: explicit picks first, then best-ranked due today/overdue. */
export function topThree<T extends TaskLike>(tasks: T[], on: string): T[] {
  const open = tasks.filter(isOpen);
  const picked = open.filter((t) => t.top_priority_on === on);
  const rest = sortTasks(open.filter((t) => t.top_priority_on !== on && (plannedDay(t) === on || isOverdue(t, on))), 'priority');
  return [...picked, ...rest].slice(0, 3);
}

export interface DayProgress { total: number; completed: number; remaining: number; percent: number }
export function dayProgress(tasks: TaskLike[], on: string): DayProgress {
  const day = tasks.filter((t) => !t.deleted_at && t.status !== 'cancelled' &&
    (plannedDay(t) === on || (t.status === 'completed' && t.completed_at?.slice(0, 10) === on)));
  const completed = day.filter((t) => t.status === 'completed').length;
  const total = day.length;
  return { total, completed, remaining: total - completed, percent: total ? Math.round((completed / total) * 100) : 0 };
}

// ---------------------------- Scheduling ------------------------------
export interface Conflict { a: string; b: string; overlapMin: number }
/** Overlapping timed tasks on the same day. */
export function scheduleConflicts(tasks: TaskLike[], on: string): Conflict[] {
  const timed = tasks
    .filter((t) => isOpen(t) && plannedDay(t) === on && t.start_time)
    .map((t) => {
      const s = timeToMinutes(t.start_time)!;
      return { id: t.id, s, e: s + (t.duration_min ?? 30) };
    })
    .sort((x, y) => x.s - y.s);
  const out: Conflict[] = [];
  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length; j++) {
      const a = timed[i]!, b = timed[j]!;
      if (b.s >= a.e) break;
      out.push({ a: a.id, b: b.id, overlapMin: Math.min(a.e, b.e) - b.s });
    }
  }
  return out;
}

export interface Workload { plannedMin: number; actualMin: number; capacityMin: number; overloaded: boolean; taskCount: number }
export function workload(tasks: TaskLike[], on: string, capacityMin = 8 * 60): Workload {
  const day = tasks.filter((t) => !t.deleted_at && t.status !== 'cancelled' && plannedDay(t) === on);
  const plannedMin = day.reduce((s, t) => s + (t.duration_min ?? 30), 0);
  const actualMin = day.reduce((s, t) => s + (t.actual_min ?? 0), 0);
  return { plannedMin, actualMin, capacityMin, overloaded: plannedMin > capacityMin, taskCount: day.length };
}

// ------------------------ Smart suggestions ---------------------------
export type SuggestionKind = 'overdue' | 'deadline_clash' | 'no_owner' | 'stale' | 'overloaded_day' | 'delegate' | 'reschedule' | 'prioritize';
export interface Suggestion { kind: SuggestionKind; taskIds: string[]; message: string; proposal?: { taskId: string; field: string; value: unknown } }

/**
 * Non-destructive recommendations. Never mutates tasks: a proposal must be accepted by the user.
 */
export function suggestions(tasks: TaskLike[], on: string, opts: { userId?: string; staleDays?: number; capacityMin?: number } = {}): Suggestion[] {
  const open = tasks.filter(isOpen);
  const out: Suggestion[] = [];
  const staleDays = opts.staleDays ?? 7;

  const overdue = open.filter((t) => isOverdue(t, on));
  if (overdue.length) out.push({ kind: 'overdue', taskIds: overdue.map((t) => t.id), message: `${overdue.length} task(s) are overdue` });

  const byDue = new Map<string, TaskLike[]>();
  for (const t of open.filter((t) => t.due_date && t.due_date >= on && (t.priority === 'urgent' || t.priority === 'high'))) {
    byDue.set(t.due_date!, [...(byDue.get(t.due_date!) ?? []), t]);
  }
  for (const [d, list] of byDue) {
    if (list.length >= 3) out.push({ kind: 'deadline_clash', taskIds: list.map((t) => t.id), message: `${list.length} high-priority deadlines on ${d}` });
  }

  const unowned = open.filter((t) => t.workspace === 'work' && !t.assignee_id);
  if (unowned.length) out.push({ kind: 'no_owner', taskIds: unowned.map((t) => t.id), message: `${unowned.length} work task(s) have no owner` });

  const staleCut = toDateKey(addDays(parseDateKey(on), -staleDays));
  const stale = open.filter((t) => t.status !== 'waiting' && t.updated_at && t.updated_at.slice(0, 10) < staleCut);
  if (stale.length) out.push({ kind: 'stale', taskIds: stale.map((t) => t.id), message: `${stale.length} task(s) show no progress for ${staleDays}+ days` });

  // Overloaded days in the next 7 days → propose moving lowest-priority task to the lightest day
  const horizon = Array.from({ length: 7 }, (_, i) => toDateKey(addDays(parseDateKey(on), i)));
  const loads = horizon.map((d) => ({ d, w: workload(open, d, opts.capacityMin) }));
  const lightest = [...loads].sort((a, b) => a.w.plannedMin - b.w.plannedMin)[0];
  for (const { d, w } of loads.filter((l) => l.w.overloaded)) {
    const dayTasks = sortTasks(open.filter((t) => plannedDay(t) === d), 'priority');
    const candidate = dayTasks[dayTasks.length - 1];
    out.push({
      kind: 'overloaded_day', taskIds: dayTasks.map((t) => t.id),
      message: `${d} is overloaded (${Math.round(w.plannedMin / 60)}h planned)`,
      ...(candidate && lightest && lightest.d !== d
        ? { proposal: { taskId: candidate.id, field: candidate.start_date ? 'start_date' : 'due_date', value: lightest.d } } : {}),
    });
  }

  // Delegation candidates: my own low/medium work tasks when I'm overloaded today
  if (opts.userId && loads[0]?.w.overloaded) {
    const delegable = open.filter((t) => t.workspace === 'work' && t.assignee_id === opts.userId &&
      (t.priority === 'low' || t.priority === 'medium') && plannedDay(t) === on);
    if (delegable.length) out.push({ kind: 'delegate', taskIds: delegable.map((t) => t.id), message: `Consider delegating ${delegable.length} lower-priority task(s)` });
  }

  const urgentUnscheduled = open.filter((t) => t.priority === 'urgent' && !plannedDay(t));
  if (urgentUnscheduled.length) out.push({ kind: 'prioritize', taskIds: urgentUnscheduled.map((t) => t.id), message: `${urgentUnscheduled.length} urgent task(s) have no date` });
  return out;
}

/** Ordering key between two neighbours (for drag & drop without renumbering). */
export const between = (prev?: number, next?: number) =>
  prev === undefined && next === undefined ? 0 : prev === undefined ? next! - 1 : next === undefined ? prev + 1 : (prev + next) / 2;

/**
 * Values for the next occurrence of a recurring task once it is completed (null if none).
 * Start/due dates shift together; status, time tracking and Top-3 are reset. Never changes the completed task itself.
 */
export function nextOccurrence<T extends TaskLike & { recurrence?: unknown }>(t: T): { next: string; values: Record<string, unknown> } | null {
  const rule = t.recurrence as Recurrence | null | undefined;
  const anchor = t.due_date ?? t.start_date;
  if (!rule || !anchor) return null;
  const a = parseDateKey(anchor);
  const next = expandRecurrence(anchor, rule, toDateKey(addDays(a, 1)), toDateKey(addDays(a, 800)), 2)[0];
  if (!next) return null;
  const shift = (d: string | null) => (d ? toDateKey(addDays(parseDateKey(next), Math.round((parseDateKey(d).getTime() - a.getTime()) / 864e5))) : null);
  const { id: _i, created_at: _c, updated_at: _u, version: _v, server_seq: _s, owner_id: _o, completed_at: _ca, deleted_at: _d, ...copy } = t as unknown as Record<string, unknown>;
  void _i; void _c; void _u; void _v; void _s; void _o; void _ca; void _d;
  return { next, values: { ...copy, status: 'todo', actual_min: null, top_priority_on: null, start_date: shift(t.start_date), due_date: shift(t.due_date) } };
}
