'use client';
import { useMemo } from 'react';
import { eachDayOfInterval, format } from 'date-fns';
import { expandRecurrence, nextAnnualOccurrence, parseDateKey, toDateKey, type Recurrence, type Row, type Task } from '@lp/core';
import { useRows } from './app-context';

export type CalKind = 'event' | 'task' | 'meeting' | 'date' | 'trip';
export interface CalItem { key: string; kind: CalKind; id: string; date: string; time: string | null; endTime: string | null; title: string; color: string; workspace: 'personal' | 'work'; href: string | null; done?: boolean }
export const KIND_COLOR: Record<CalKind, string> = { event: '#8EC5FF', task: '#F6D365', meeting: '#C3B1E1', date: '#F4A3A3', trip: '#7FC8A9' };
export const KIND_LABEL: Record<CalKind, string> = { event: 'Events', task: 'Tasks', meeting: 'Meetings', date: 'Birthdays & dates', trip: 'Trips' };

type Event = Row<'events'>;
const localKey = (iso: string) => format(new Date(iso), 'yyyy-MM-dd');
const localTime = (iso: string) => format(new Date(iso), 'HH:mm');

/** Unified, read-only projection of everything dated in [from, to] that this user can see locally. */
export function useCalendarItems(from: string, to: string) {
  const events = useRows<Event>('events');
  const tasks = useRows<Task>('tasks');
  const meetings = useRows<Row<'meetings'>>('meetings');
  const dates = useRows<Row<'important_dates'>>('important_dates');
  const trips = useRows<Row<'trips'>>('trips');
  return useMemo(() => {
    if (!events || !tasks || !meetings || !dates || !trips) return null;
    const out: CalItem[] = [];
    for (const e of events) {
      const start = localKey(e.starts_at);
      const durMs = e.ends_at ? new Date(e.ends_at).getTime() - new Date(e.starts_at).getTime() : 0;
      for (const d of expandRecurrence(start, e.recurrence as Recurrence | null, from, to)) {
        const t = e.all_day ? null : localTime(e.starts_at);
        const end = !e.all_day && e.ends_at ? format(new Date(new Date(`${d}T${t}`).getTime() + durMs), 'HH:mm') : null;
        out.push({ key: `e:${e.id}:${d}`, kind: 'event', id: e.id, date: d, time: t, endTime: end, title: e.title, color: e.color ?? KIND_COLOR.event, workspace: e.category === 'work' ? 'work' : 'personal', href: null });
      }
    }
    for (const t of tasks) {
      if (t.status === 'cancelled' || t.parent_task_id) continue;
      const href = `/tasks?ws=${t.workspace}&open=${t.id}`;
      if (t.start_date && t.start_time && t.start_date >= from && t.start_date <= to) {
        const end = t.duration_min ? format(new Date(new Date(`${t.start_date}T${t.start_time}`).getTime() + t.duration_min * 60000), 'HH:mm') : null;
        out.push({ key: `ts:${t.id}`, kind: 'task', id: t.id, date: t.start_date, time: t.start_time.slice(0, 5), endTime: end, title: t.title, color: t.color ?? KIND_COLOR.task, workspace: t.workspace, href, done: t.status === 'completed' });
      }
      if (t.due_date && t.due_date >= from && t.due_date <= to && t.due_date !== t.start_date)
        out.push({ key: `td:${t.id}`, kind: 'task', id: t.id, date: t.due_date, time: null, endTime: null, title: `Due: ${t.title}`, color: t.color ?? KIND_COLOR.task, workspace: t.workspace, href, done: t.status === 'completed' });
    }
    for (const m of meetings) {
      const d = localKey(m.starts_at);
      if (d < from || d > to || m.status === 'cancelled') continue;
      out.push({ key: `m:${m.id}`, kind: 'meeting', id: m.id, date: d, time: localTime(m.starts_at), endTime: m.ends_at ? localTime(m.ends_at) : null, title: m.title, color: KIND_COLOR.meeting, workspace: m.workspace, href: `/meetings?open=${m.id}` });
    }
    for (const x of dates) {
      for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
        const n = nextAnnualOccurrence(x.event_date, `${y}-01-01`);
        if (n.date >= from && n.date <= to && n.date.startsWith(String(y)))
          out.push({ key: `d:${x.id}:${y}`, kind: 'date', id: x.id, date: n.date, time: null, endTime: null, title: `${x.date_type === 'birthday' ? '🎂 ' : ''}${x.name}${x.year_known && n.yearsSince > 0 ? ` (${n.yearsSince})` : ''}`, color: KIND_COLOR.date, workspace: 'personal', href: '/occasions' });
      }
    }
    for (const tr of trips) {
      const a = tr.start_date > from ? tr.start_date : from, b = tr.end_date < to ? tr.end_date : to;
      if (a > b) continue;
      for (const d of eachDayOfInterval({ start: parseDateKey(a), end: parseDateKey(b) }).map(toDateKey))
        out.push({ key: `t:${tr.id}:${d}`, kind: 'trip', id: tr.id, date: d, time: null, endTime: null, title: `✈ ${tr.title}`, color: KIND_COLOR.trip, workspace: 'personal', href: `/travel/view?id=${tr.id}` });
    }
    return out.sort((p, q) => p.date.localeCompare(q.date) || (p.time ?? '').localeCompare(q.time ?? ''));
  }, [events, tasks, meetings, dates, trips, from, to]);
}

/** RFC 5545 export of the given items (floating local times). */
export function toICS(items: CalItem[]) {
  const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Life Planner//EN', 'CALSCALE:GREGORIAN'];
  for (const i of items) {
    const d = i.date.replace(/-/g, '');
    lines.push('BEGIN:VEVENT', `UID:${i.key.replace(/:/g, '-')}@life-planner`, `DTSTAMP:${stamp}`);
    if (i.time) {
      lines.push(`DTSTART:${d}T${i.time.replace(':', '')}00`);
      if (i.endTime) lines.push(`DTEND:${d}T${i.endTime.replace(':', '')}00`);
    } else lines.push(`DTSTART;VALUE=DATE:${d}`);
    lines.push(`SUMMARY:${esc(i.title)}`, `CATEGORIES:${i.kind.toUpperCase()}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
