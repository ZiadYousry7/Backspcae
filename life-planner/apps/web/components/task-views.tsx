'use client';
import { useMemo, useState } from 'react';
import { DndContext, PointerSensor, KeyboardSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { addDays, addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  PRIORITY_LABEL, TASK_STATUSES, TASK_STATUS_LABEL, canManageTask, daysBetween, isOverdue, plannedDay, priorityColor, statusColor,
  toDateKey, today, type Task, type TaskStatus,
} from '@lp/core';
import { useMe } from '@/lib/me';
import { fmtDate, weekStartsOn } from '@/lib/format';
import { toast } from '@/lib/toast';
import { TaskCard, useTaskActions } from './tasks';
import { Badge, Empty, cx } from './ui';

function DraggableCard({ t, onOpen }: { t: Task; onOpen: (t: Task) => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: t.id });
  return (
    <div ref={setNodeRef} {...attributes} {...listeners} style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)` } : undefined}
      className={cx('touch-none', isDragging && 'relative z-10 opacity-80 shadow-lg')}>
      <TaskCard t={t} onOpen={onOpen} />
    </div>
  );
}
function Column({ id, title, color, count, children }: { id: string; title: string; color: string; count: number; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={cx('flex w-72 shrink-0 flex-col gap-2 rounded-2xl bg-surface-2 p-2', isOver && 'ring-2 ring-blue')} data-testid={`column-${id}`}>
      <div className="flex items-center gap-2 px-1 text-sm font-semibold"><span className="h-2 w-2 rounded-full" style={{ background: color }} />{title}<span className="ml-auto text-xs text-muted">{count}</span></div>
      {children}
    </div>
  );
}

export function KanbanView({ tasks, onOpen }: { tasks: Task[]; onOpen: (t: Task) => void }) {
  const { update, setStatus } = useTaskActions();
  const { user, role } = useMe();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const cols = TASK_STATUSES.map((s) => ({ s, items: tasks.filter((t) => t.status === s).sort((a, b) => a.sort_order - b.sort_order) }));
  const onDragEnd = (e: DragEndEvent) => {
    const t = tasks.find((x) => x.id === e.active.id); const to = e.over?.id as TaskStatus | undefined;
    if (!t || !to || to === t.status) return;
    const perm = canManageTask({ userId: user.id, role, task: t });
    if (!perm.progress) return toast.error('You can only view this task.');
    const max = Math.max(0, ...(cols.find((c) => c.s === to)?.items.map((x) => x.sort_order) ?? [0]));
    void update('tasks', t.id, { sort_order: max + 1 }).then(() => setStatus({ ...t, sort_order: max + 1 }, to));
  };
  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="flex gap-3 overflow-x-auto pb-3">
        {cols.map(({ s, items }) => (
          <Column key={s} id={s} title={TASK_STATUS_LABEL[s]} color={statusColor[s]} count={items.length}>
            {items.map((t) => <DraggableCard key={t.id} t={t} onOpen={onOpen} />)}
            {!items.length && <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted">Drop here</div>}
          </Column>
        ))}
      </div>
    </DndContext>
  );
}

export function CalendarView({ tasks, onOpen, onAddOn }: { tasks: Task[]; onOpen: (t: Task) => void; onAddOn: (d: string) => void }) {
  const { settings } = useMe();
  const ws = weekStartsOn(settings?.week_start);
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const days = eachDayOfInterval({ start: startOfWeek(month, { weekStartsOn: ws }), end: endOfWeek(endOfMonth(month), { weekStartsOn: ws }) });
  const byDay = useMemo(() => { const m = new Map<string, Task[]>(); for (const t of tasks) { const d = plannedDay(t); if (d) m.set(d, [...(m.get(d) ?? []), t]); } return m; }, [tasks]);
  const now = today();
  return (
    <div className="card p-2">
      <div className="mb-2 flex items-center justify-between px-2">
        <button className="btn-ghost p-1.5" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month"><ChevronLeft size={16} /></button>
        <div className="font-semibold">{format(month, 'MMMM yyyy')}</div>
        <button className="btn-ghost p-1.5" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month"><ChevronRight size={16} /></button>
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl bg-border text-xs">
        {days.slice(0, 7).map((d) => <div key={d.toISOString()} className="bg-surface-2 p-1.5 text-center font-medium text-muted">{format(d, 'EEE')}</div>)}
        {days.map((d) => { const k = toDateKey(d); const list = byDay.get(k) ?? []; return (
          <div key={k} className={cx('min-h-24 bg-surface p-1', !isSameMonth(d, month) && 'opacity-50')}>
            <button className={cx('mb-1 w-6 rounded-full text-center', k === now && 'bg-primary text-on-primary')} onClick={() => onAddOn(k)} title="Add task on this day">{format(d, 'd')}</button>
            {list.slice(0, 4).map((t) => (
              <button key={t.id} onClick={() => onOpen(t)} className={cx('mb-0.5 block w-full truncate rounded px-1 text-left', t.status === 'completed' && 'line-through opacity-60')}
                style={{ background: `${priorityColor[t.priority]}33` }}>{t.start_time ? t.start_time.slice(0, 5) + ' ' : ''}{t.title}</button>
            ))}
            {list.length > 4 && <div className="text-muted">+{list.length - 4} more</div>}
          </div>); })}
      </div>
    </div>
  );
}

export function WeeklyView({ tasks, onOpen }: { tasks: Task[]; onOpen: (t: Task) => void }) {
  const { settings } = useMe();
  const [start, setStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: weekStartsOn(settings?.week_start) }));
  const days = Array.from({ length: 7 }, (_, i) => toDateKey(addDays(start, i)));
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <button className="btn-outline px-2" onClick={() => setStart(addDays(start, -7))} aria-label="Previous week"><ChevronLeft size={16} /></button>
        <span className="text-sm font-medium">{fmtDate(days[0])} – {fmtDate(days[6])}</span>
        <button className="btn-outline px-2" onClick={() => setStart(addDays(start, 7))} aria-label="Next week"><ChevronRight size={16} /></button>
      </div>
      <div className="grid gap-3 md:grid-cols-7">
        {days.map((d) => { const list = tasks.filter((t) => plannedDay(t) === d); const mins = list.reduce((s, t) => s + (t.duration_min ?? 30), 0); return (
          <div key={d} className={cx('rounded-2xl bg-surface-2 p-2', d === today() && 'ring-2 ring-blue')}>
            <div className="mb-2 flex justify-between text-xs font-semibold"><span>{fmtDate(d, 'EEE d')}</span><span className={cx('text-muted', mins > 480 && 'text-coral')}>{Math.round(mins / 6) / 10}h</span></div>
            <div className="space-y-1.5">{list.map((t) => <TaskCard key={t.id} t={t} onOpen={onOpen} compact />)}</div>
          </div>); })}
      </div>
    </div>
  );
}

export function TimelineView({ tasks, onOpen }: { tasks: Task[]; onOpen: (t: Task) => void }) {
  const dated = tasks.filter((t) => t.start_date || t.due_date).sort((a, b) => (plannedDay(a) ?? '').localeCompare(plannedDay(b) ?? ''));
  if (!dated.length) return <Empty title="Nothing to show on the timeline" hint="Give tasks a start and due date to see them here." />;
  const min = dated.reduce((m, t) => ((t.start_date ?? t.due_date)! < m ? (t.start_date ?? t.due_date)! : m), today());
  const max = dated.reduce((m, t) => ((t.due_date ?? t.start_date)! > m ? (t.due_date ?? t.start_date)! : m), today());
  const span = Math.max(1, daysBetween(min, max) + 1);
  const pos = (d: string) => (daysBetween(min, d) / span) * 100;
  return (
    <div className="card overflow-x-auto">
      <div className="min-w-[720px]">
        <div className="relative mb-2 h-5 text-xs text-muted"><span className="absolute left-0">{fmtDate(min)}</span><span className="absolute right-0">{fmtDate(max)}</span>
          <span className="absolute -translate-x-1/2 font-semibold text-blue" style={{ left: `${pos(today())}%` }}>Today</span></div>
        {dated.map((t) => { const s = t.start_date ?? t.due_date!; const e = t.due_date ?? t.start_date!; return (
          <div key={t.id} className="relative mb-1.5 flex h-8 items-center">
            <button onClick={() => onOpen(t)} title={`${t.title} · ${fmtDate(s)} → ${fmtDate(e)}`}
              className={cx('absolute h-6 truncate rounded-lg px-2 text-left text-xs font-medium', isOverdue(t, today()) && 'ring-2 ring-coral')}
              style={{ left: `${pos(s)}%`, width: `max(${((daysBetween(s, e) + 1) / span) * 100}%, 2.5rem)`, background: `${statusColor[t.status]}66` }}>{t.title}</button>
          </div>); })}
        <div className="pointer-events-none relative h-0"><div className="absolute -top-[calc(100%)] bottom-0 w-px bg-blue" style={{ left: `${pos(today())}%` }} /></div>
      </div>
    </div>
  );
}

export function TableView({ tasks, onOpen }: { tasks: Task[]; onOpen: (t: Task) => void }) {
  const { personName } = useMe();
  if (!tasks.length) return <Empty title="No tasks match" />;
  return (
    <div className="card overflow-x-auto p-0">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="bg-surface-2 text-left text-xs text-muted"><tr>{['Title', 'Status', 'Priority', 'Start', 'Due', 'Assignee', 'Workspace'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
        <tbody>{tasks.map((t) => (
          <tr key={t.id} className="cursor-pointer border-t border-border hover:bg-surface-2" onClick={() => onOpen(t)}>
            <td className="px-3 py-2 font-medium">{t.title}</td>
            <td className="px-3 py-2"><Badge color={statusColor[t.status]}>{TASK_STATUS_LABEL[t.status]}</Badge></td>
            <td className="px-3 py-2"><Badge color={priorityColor[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge></td>
            <td className="px-3 py-2">{fmtDate(t.start_date)}</td>
            <td className={cx('px-3 py-2', isOverdue(t, today()) && 'font-semibold text-coral')}>{fmtDate(t.due_date)}</td>
            <td className="px-3 py-2">{t.workspace === 'work' ? personName(t.assignee_id) : '—'}</td>
            <td className="px-3 py-2">{t.workspace === 'work' ? 'Work' : 'Personal'}</td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}
