'use client';
import { useMemo } from 'react';
import { calendarItems, type Row, type Task } from '@lp/core';
import { useRows } from './app-context';

export { KIND_COLOR, KIND_LABEL, toICS, type CalItem, type CalKind } from '@lp/core';

/** Unified, read-only projection of everything dated in [from, to] that this user can see locally. */
export function useCalendarItems(from: string, to: string) {
  const events = useRows<Row<'events'>>('events');
  const tasks = useRows<Task>('tasks');
  const meetings = useRows<Row<'meetings'>>('meetings');
  const dates = useRows<Row<'important_dates'>>('important_dates');
  const trips = useRows<Row<'trips'>>('trips');
  return useMemo(() => (events && tasks && meetings && dates && trips ? calendarItems({ events, tasks, meetings, dates, trips }, from, to) : null), [events, tasks, meetings, dates, trips, from, to]);
}
