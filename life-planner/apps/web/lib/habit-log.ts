'use client';
import { habitLogId, type Habit } from '@lp/core';
import { useApp, useMutate } from './app-context';

/** Deterministic id per habit+day → logs from several devices converge (last-write-wins). */
export function useLog() {
  const { store } = useApp();
  const { create, update } = useMutate();
  return async (h: Habit, date: string, value: number) => {
    const id = habitLogId(h.id, date);
    const cur = await store.get('habit_logs', id);
    if (cur && !cur.deleted_at) await update('habit_logs', id, { value });
    else await create('habit_logs', { id, habit_id: h.id, log_date: date, value });
  };
}
