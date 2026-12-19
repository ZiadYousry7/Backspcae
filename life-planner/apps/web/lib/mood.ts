'use client';
import { moodLogId, type Mood } from '@lp/core';
import { useApp, useMutate } from './app-context';

/** Deterministic id per user+day: two devices logging the same day converge on one row (last-write-wins). */
export function useSetMood() {
  const { store, user } = useApp();
  const { create, update, remove } = useMutate();
  return async (date: string, mood: Mood | null, note: string | null) => {
    const id = moodLogId(user.id, date);
    const cur = await store.get('mood_logs', id);
    if (!mood) { if (cur && !cur.deleted_at) await remove('mood_logs', id); return; }
    if (cur && !cur.deleted_at) await update('mood_logs', id, { mood, note });
    else await create('mood_logs', { id, log_date: date, mood, note });
  };
}
