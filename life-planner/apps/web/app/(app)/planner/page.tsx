'use client';
import { useMemo, useState } from 'react';
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { addDays, format } from 'date-fns';
import { AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  canManageTask, dayProgress, isOpen, minutesToTime, parseDateKey, plannedDay, priorityColor, scheduleConflicts, timeToMinutes,
  toDateKey, today, topThree, workload, type CalendarEvent, type Task,
} from '@lp/core';
import { useMutate, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, hours } from '@/lib/format';
import { toast } from '@/lib/toast';
import { TaskCard, TaskDetail } from '@/components/tasks';
import { Card, PageHeader, Progress, Spinner, Stat, cx } from '@/components/ui';

const START_H = 6, END_H = 23, SLOT = 30, PX_PER_MIN = 1.2;

function Draggable({ id, children }: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({ id });
  return <div ref={setNodeRef} {...attributes} {...listeners} className="touch-none" style={transform ? { transform: `translate(${transform.x}px,${transform.y}px)`, zIndex: 20, position: 'relative' } : undefined}>{children}</div>;
}
function Slot({ min }: { min: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: `slot-${min}` });
  return <div ref={setNodeRef} className={cx('border-t border-border/60', isOver && 'bg-blue-soft')} style={{ height: SLOT * PX_PER_MIN }} />;
}
function Unscheduled({ children }: { children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'unscheduled' });
  return <div ref={setNodeRef} className={cx('min-h-24 space-y-2 rounded-xl p-1', isOver && 'bg-yellow-soft')}>{children}</div>;
}

export default function PlannerPage() {
  const tasks = useRows<Task>('tasks');
  const events = useRows<CalendarEvent>('events');
  const { update } = useMutate();
  const { user, role } = useMe();
  const [day, setDay] = useState(today());
  const [openId, setOpenId] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const list = useMemo(() => (tasks ?? []).filter((t) => !t.parent_task_id), [tasks]);
  const dayTasks = list.filter((t) => plannedDay(t) === day && t.status !== 'cancelled');
  const timed = dayTasks.filter((t) => t.start_time && isOpen(t));
  const untimed = list.filter((t) => isOpen(t) && (plannedDay(t) === day ? !t.start_time : !plannedDay(t) || (plannedDay(t)! < day && day === today())));
  const conflicts = scheduleConflicts(list, day);
  const conflictIds = new Set(conflicts.flatMap((c) => [c.a, c.b]));
  const load = workload(list, day);
  const prog = dayProgress(list, day);
  const top = topThree(list, day);
  const dayEvents = (events ?? []).filter((e) => toDateKey(new Date(e.starts_at)) === day);

  const onDragEnd = (e: DragEndEvent) => {
    const t = list.find((x) => x.id === e.active.id); const over = String(e.over?.id ?? '');
    if (!t || !over) return;
    if (!canManageTask({ userId: user.id, role, task: t }).manage) return toast.error('Only the task owner can reschedule this task.');
    if (over === 'unscheduled') void update('tasks', t.id, { start_time: null });
    else if (over.startsWith('slot-')) void update('tasks', t.id, { start_date: day, start_time: minutesToTime(Number(over.slice(5))), duration_min: t.duration_min ?? 30 });
  };

  if (!tasks) return <Spinner />;
  const slots = Array.from({ length: ((END_H - START_H) * 60) / SLOT }, (_, i) => START_H * 60 + i * SLOT);
  const top0 = START_H * 60;
  const open = list.find((t) => t.id === openId) ?? null;
  return (
    <div>
      <PageHeader title="Daily Planner" subtitle="Drag tasks into time blocks. Overlaps and overloads are flagged — nothing is moved without you."
        actions={<div className="flex items-center gap-2">
          <button className="btn-outline px-2" onClick={() => setDay(toDateKey(addDays(parseDateKey(day), -1)))} aria-label="Previous day"><ChevronLeft size={16} /></button>
          <input type="date" className="input w-40" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Day" />
          <button className="btn-outline px-2" onClick={() => setDay(toDateKey(addDays(parseDateKey(day), 1)))} aria-label="Next day"><ChevronRight size={16} /></button>
          <button className="btn-ghost" onClick={() => setDay(today())}>Today</button></div>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Progress" value={`${prog.percent}%`} hint={`${prog.completed}/${prog.total} done`} tone="green" />
        <Stat label="Planned" value={hours(load.plannedMin)} hint={`of ${hours(load.capacityMin)} capacity`} tone={load.overloaded ? 'coral' : 'blue'} />
        <Stat label="Actual time logged" value={hours(load.actualMin)} tone="lavender" />
        <Stat label="Conflicts" value={conflicts.length} hint={conflicts.length ? 'Overlapping time blocks' : 'No overlaps'} tone={conflicts.length ? 'coral' : 'yellow'} />
      </div>
      {load.overloaded && <div className="mb-4 flex items-center gap-2 rounded-xl bg-coral-soft p-3 text-sm"><AlertTriangle size={16} /> {fmtDate(day)} is overloaded. Consider moving lower-priority tasks — see Suggestions in My Tasks.</div>}
      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
          <Card title={format(parseDateKey(day), 'EEEE, d MMMM')}>
            <div className="relative flex">
              <div className="w-12 shrink-0 text-right text-[10px] text-muted">
                {slots.map((m) => <div key={m} style={{ height: SLOT * PX_PER_MIN }} className="-mt-1.5 pr-1">{m % 60 === 0 ? minutesToTime(m) : ''}</div>)}
              </div>
              <div className="relative flex-1">
                {slots.map((m) => <Slot key={m} min={m} />)}
                {dayEvents.filter((ev) => !ev.all_day).map((ev) => { const s = new Date(ev.starts_at); const sm = s.getHours() * 60 + s.getMinutes();
                  const em = ev.ends_at ? new Date(ev.ends_at).getHours() * 60 + new Date(ev.ends_at).getMinutes() : sm + 60; return (
                  <div key={ev.id} className="pointer-events-none absolute right-1 w-1/3 overflow-hidden rounded-lg border border-lavender bg-lavender-soft px-2 py-1 text-xs"
                    style={{ top: (sm - top0) * PX_PER_MIN, height: Math.max(20, (em - sm) * PX_PER_MIN) }}>📅 {ev.title}</div>); })}
                {timed.map((t) => { const s = timeToMinutes(t.start_time)!; const d = t.duration_min ?? 30; return (
                  <div key={t.id} className="absolute left-1 right-[35%]" style={{ top: (s - top0) * PX_PER_MIN }}>
                    <Draggable id={t.id}>
                      <button onClick={() => setOpenId(t.id)} className={cx('block w-full overflow-hidden rounded-lg px-2 py-1 text-left text-xs font-medium', conflictIds.has(t.id) && 'ring-2 ring-coral')}
                        style={{ height: Math.max(22, d * PX_PER_MIN - 2), background: `${priorityColor[t.priority]}40`, borderLeft: `3px solid ${priorityColor[t.priority]}` }}>
                        {t.start_time!.slice(0, 5)} · {t.title} <span className="text-muted">({hours(d)})</span>
                      </button>
                    </Draggable>
                  </div>); })}
              </div>
            </div>
          </Card>
          <div className="space-y-4">
            <Card title="Top 3 today">
              {top.length ? <div className="space-y-2">{top.map((t, i) => <div key={t.id} className="flex items-center gap-2"><span className="w-4 text-sm font-bold text-amber">{i + 1}</span><div className="flex-1"><TaskCard t={t} onOpen={(x) => setOpenId(x.id)} compact /></div></div>)}</div>
                : <p className="muted">Star tasks to set your top priorities.</p>}
              <Progress value={prog.percent} className="mt-3" />
            </Card>
            <Card title={`To schedule (${untimed.length})`}>
              <Unscheduled>
                {untimed.slice(0, 40).map((t) => <Draggable key={t.id} id={t.id}><TaskCard t={t} onOpen={(x) => setOpenId(x.id)} compact /></Draggable>)}
                {!untimed.length && <p className="muted p-2">Everything for this day has a time.</p>}
              </Unscheduled>
            </Card>
            {dayEvents.filter((e) => e.all_day).length > 0 && <Card title="All-day">{dayEvents.filter((e) => e.all_day).map((e) => <div key={e.id} className="text-sm">📅 {e.title}</div>)}</Card>}
          </div>
        </div>
      </DndContext>
      <TaskDetail task={open} onClose={() => setOpenId(null)} onOpen={(t) => setOpenId(t.id)} />
    </div>
  );
}
