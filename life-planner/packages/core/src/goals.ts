import { daysBetween } from './dates';

export interface GoalLike {
  id: string; status: string; target_value: number | null; current_value: number;
  start_date: string | null; target_date: string | null; deleted_at?: string | null;
}
export interface MilestoneLike { goal_id: string; is_done: boolean; kind?: string; deleted_at?: string | null }

/** Progress = value-based when a target exists, else milestone-based; completed goals are 100%. */
export function goalProgress(g: GoalLike, milestones: MilestoneLike[] = []): number {
  if (g.status === 'completed') return 100;
  if (g.target_value && Number(g.target_value) > 0) {
    return Math.max(0, Math.min(100, Math.round((Number(g.current_value) / Number(g.target_value)) * 100)));
  }
  const ms = milestones.filter((m) => m.goal_id === g.id && !m.deleted_at);
  return ms.length ? Math.round((ms.filter((m) => m.is_done).length / ms.length) * 100) : 0;
}

export type GoalHealth = 'completed' | 'overdue' | 'approaching' | 'on_track' | 'behind' | 'no_deadline' | 'inactive';

/** Compares progress with elapsed time so the user sees "behind" before it's overdue. */
export function goalHealth(g: GoalLike, on: string, milestones: MilestoneLike[] = [], approachingDays = 14): GoalHealth {
  if (g.status === 'completed') return 'completed';
  if (g.status === 'cancelled' || g.status === 'paused') return 'inactive';
  if (!g.target_date) return 'no_deadline';
  const left = daysBetween(on, g.target_date);
  if (left < 0) return 'overdue';
  const progress = goalProgress(g, milestones);
  if (g.start_date) {
    const total = Math.max(1, daysBetween(g.start_date, g.target_date));
    const elapsedPct = Math.min(100, (daysBetween(g.start_date, on) / total) * 100);
    if (progress + 10 < elapsedPct) return left <= approachingDays ? 'approaching' : 'behind';
  }
  return left <= approachingDays ? 'approaching' : 'on_track';
}

export function goalSummary(goals: GoalLike[], on: string, milestones: MilestoneLike[] = []) {
  const live = goals.filter((g) => !g.deleted_at);
  const health = live.map((g) => goalHealth(g, on, milestones));
  const finished = live.filter((g) => g.status === 'completed' || g.status === 'cancelled');
  return {
    active: live.filter((g) => g.status === 'active' || g.status === 'not_started').length,
    completed: health.filter((h) => h === 'completed').length,
    overdue: health.filter((h) => h === 'overdue').length,
    approaching: health.filter((h) => h === 'approaching').length,
    achievementRate: finished.length ? Math.round((live.filter((g) => g.status === 'completed').length / finished.length) * 100) : 0,
    averageProgress: live.length ? Math.round(live.reduce((s, g) => s + goalProgress(g, milestones), 0) / live.length) : 0,
  };
}
