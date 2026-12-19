'use client';
import { useMemo, useState } from 'react';
import { CalendarDays, Check, Clock, Flag, Star, User as UserIcon } from 'lucide-react';
import {
  PRIORITIES, PRIORITY_LABEL, TASK_STATUSES, TASK_STATUS_LABEL, canManageTask, expandRecurrence, isOverdue, priorityColor,
  statusColor, taskSchema, today, type Goal, type Project, type Recurrence, type Row, type Task,
} from '@lp/core';
import { addDays, format } from 'date-fns';
import { useMutate, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, hours } from '@/lib/format';
import { toast } from '@/lib/toast';
import { EntityForm, opts, type FieldSpec, type Values } from './form';
import { Attachments, Comments } from './collab';
import { Badge, Modal, Tabs, cx } from './ui';

type Category = Row<'task_categories'>;
type Checklist = Row<'task_checklist_items'>;

export function useTaskContext() {
  const projects = useRows<Project>('projects');
  const categories = useRows<Category>('task_categories');
  const goals = useRows<Goal>('goals');
  const me = useMe();
  return { projects: projects ?? [], categories: categories ?? [], goals: goals ?? [], me };
}

const RECUR = [{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }];

export function taskFields(ws: 'personal' | 'work', ctx: ReturnType<typeof useTaskContext>, mode: { manage: boolean; progress: boolean }): FieldSpec[] {
  const { projects, categories, goals, me } = ctx;
  const statusOptions = opts(TASK_STATUSES, TASK_STATUS_LABEL).filter((o) => mode.manage || o.value !== 'completed');
  const ro = !mode.manage;
  const f: FieldSpec[] = [
    { name: 'title', label: 'Title', type: 'text', required: true, span: 2, disabled: ro },
    { name: 'description', label: 'Description', type: 'textarea', disabled: ro },
    { name: 'status', label: 'Status', type: 'select', required: true, options: statusOptions, hint: !mode.manage ? 'Completion is confirmed by the task owner — choose “Under Review” when done.' : undefined },
    { name: 'priority', label: 'Priority', type: 'select', required: true, options: opts(PRIORITIES, PRIORITY_LABEL), disabled: ro },
    { name: 'start_date', label: 'Start date', type: 'date', disabled: ro },
    { name: 'due_date', label: 'Due date', type: 'date', disabled: ro },
    { name: 'start_time', label: 'Start time', type: 'time', disabled: ro },
    { name: 'duration_min', label: 'Estimated minutes', type: 'int', min: 1, disabled: ro },
    { name: 'actual_min', label: 'Actual minutes spent', type: 'int', min: 0 },
    { name: 'project_id', label: 'Project', type: 'select', disabled: ro,
      options: projects.filter((p) => p.workspace === ws && (ws === 'personal' || p.org_id === me.org?.id)).map((p) => ({ value: p.id, label: p.name })) },
  ];
  if (ws === 'personal') {
    f.push({ name: 'category_id', label: 'Category', type: 'select', options: categories.filter((c) => c.workspace === 'personal').map((c) => ({ value: c.id, label: c.name })), disabled: ro });
    f.push({ name: 'goal_id', label: 'Linked goal', type: 'select', options: goals.map((g) => ({ value: g.id, label: g.title })), disabled: ro });
  } else {
    f.push({ name: 'assignee_id', label: 'Assignee', type: 'select', options: me.orgMembers.map((m) => ({ value: m.user_id, label: me.personName(m.user_id) })), disabled: ro });
  }
  f.push(
    { name: 'reminder_at', label: 'Reminder', type: 'datetime', disabled: ro },
    { name: 'recur_freq', label: 'Repeat', type: 'select', options: RECUR, placeholder: 'Does not repeat', disabled: ro },
    { name: 'recur_interval', label: 'Every (interval)', type: 'int', min: 1, showIf: (v) => !!v.recur_freq, disabled: ro, clearWhenHidden: true },
    { name: 'color', label: 'Color', type: 'color', disabled: ro },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  );
  return f;
}

const toFormValues = (t: Partial<Task>): Values => {
  const r = (t.recurrence ?? null) as Recurrence | null;
  return { ...t, recur_freq: r?.freq ?? null, recur_interval: r?.interval ?? 1 };
};
const fromFormValues = (v: Values) => {
  const { recur_freq, recur_interval, ...rest } = v;
  return { ...rest, recurrence: recur_freq ? { freq: recur_freq, interval: Number(recur_interval) || 1 } : null };
};

/** Completing a recurring task schedules the next occurrence (user-initiated, never automatic date changes). */
async function spawnNext(t: Task, create: ReturnType<typeof useMutate>['create']) {
  const rule = t.recurrence as Recurrence | null;
  const anchor = t.due_date ?? t.start_date;
  if (!rule || !anchor) return;
  const from = format(addDays(new Date(anchor + 'T00:00:00'), 1), 'yyyy-MM-dd');
  const next = expandRecurrence(anchor, rule, from, format(addDays(new Date(anchor + 'T00:00:00'), 800), 'yyyy-MM-dd'), 2)[0];
  if (!next) return;
  const shift = (d: string | null) => (d ? format(addDays(new Date(next + 'T00:00:00'), Math.round((new Date(d).getTime() - new Date(anchor).getTime()) / 864e5)), 'yyyy-MM-dd') : null);
  const { id: _id, created_at: _c, updated_at: _u, version: _v, server_seq: _s, owner_id: _o, completed_at: _ca, deleted_at: _d, ...copy } = t;
  void _id; void _c; void _u; void _v; void _s; void _o; void _ca; void _d;
  await create('tasks', { ...copy, status: 'todo', actual_min: null, top_priority_on: null, start_date: shift(t.start_date), due_date: shift(t.due_date) });
  toast.info(`Next occurrence scheduled for ${fmtDate(next)}`);
}

export function useTaskActions() {
  const m = useMutate();
  const { user, role } = useMe();
  return {
    ...m,
    setStatus: async (t: Task, status: string) => {
      const perm = canManageTask({ userId: user.id, role, task: t });
      if (!perm.progress) return toast.error('You can only view this task.');
      const s = status === 'completed' && !perm.manage ? 'under_review' : status;
      if (s !== status) toast.info('Sent for review — the task owner confirms completion.');
      await m.update('tasks', t.id, { status: s });
      if (s === 'completed' && t.recurrence) await spawnNext(t, m.create);
    },
    toggleTop: async (t: Task) => m.update('tasks', t.id, { top_priority_on: t.top_priority_on === today() ? null : today() }),
  };
}

export function TaskCard({ t, onOpen, compact }: { t: Task; onOpen: (t: Task) => void; compact?: boolean }) {
  const { setStatus, toggleTop } = useTaskActions();
  const { personName, user } = useMe();
  const done = t.status === 'completed';
  const overdue = isOverdue(t, today());
  return (
    <div className={cx('group flex items-start gap-2 rounded-xl border border-border bg-surface p-2.5 text-sm', done && 'opacity-60')} data-testid="task-card">
      <button aria-label={done ? 'Mark as to do' : 'Mark as completed'} onClick={() => void setStatus(t, done ? 'todo' : 'completed')}
        className={cx('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', done ? 'border-green bg-green text-white' : 'border-border hover:border-green')}>
        {done && <Check size={12} />}
      </button>
      <button className="min-w-0 flex-1 text-left" onClick={() => onOpen(t)}>
        <div className={cx('font-medium', done && 'line-through')}>{t.color && <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: t.color }} />}{t.title}</div>
        {!compact && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            <Badge color={priorityColor[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>
            <Badge color={statusColor[t.status]}>{TASK_STATUS_LABEL[t.status]}</Badge>
            {t.due_date && <span className={cx('inline-flex items-center gap-1', overdue && 'font-semibold text-coral')}><CalendarDays size={12} />{fmtDate(t.due_date, 'd MMM')}</span>}
            {t.start_time && <span className="inline-flex items-center gap-1"><Clock size={12} />{t.start_time.slice(0, 5)}{t.duration_min ? ` · ${hours(t.duration_min)}` : ''}</span>}
            {t.workspace === 'work' && t.assignee_id && t.assignee_id !== user.id && <span className="inline-flex items-center gap-1"><UserIcon size={12} />{personName(t.assignee_id)}</span>}
            {t.workspace === 'work' && <span className="chip bg-blue-soft">Work</span>}
            {t.version === 0 && <span className="chip bg-yellow-soft">Pending sync</span>}
          </div>
        )}
      </button>
      <button aria-label="Top priority today" title="Top 3 today" onClick={() => void toggleTop(t)} className={cx('p-1', t.top_priority_on === today() ? 'text-amber' : 'text-muted opacity-0 group-hover:opacity-100 focus:opacity-100')}>
        <Star size={15} fill={t.top_priority_on === today() ? 'currentColor' : 'none'} />
      </button>
    </div>
  );
}

function Checklist({ task, editable }: { task: Task; editable: boolean }) {
  const rows = useRows<Checklist>('task_checklist_items');
  const { create, update, remove } = useMutate();
  const [label, setLabel] = useState('');
  const items = (rows ?? []).filter((c) => c.task_id === task.id).sort((a, b) => a.sort_order - b.sort_order);
  const done = items.filter((i) => i.is_done).length;
  return (
    <div className="space-y-2">
      <div className="text-xs text-muted">{done}/{items.length} done</div>
      {items.map((i) => (
        <label key={i.id} className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={i.is_done} onChange={() => void update('task_checklist_items', i.id, { is_done: !i.is_done })} />
          <span className={cx('flex-1', i.is_done && 'line-through text-muted')}>{i.label}</span>
          {editable && <button className="text-xs text-coral" onClick={() => void remove('task_checklist_items', i.id)}>Remove</button>}
        </label>
      ))}
      {editable && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!label.trim()) return; void create('task_checklist_items', { task_id: task.id, label: label.trim(), sort_order: items.length }); setLabel(''); }}>
          <input className="input" placeholder="Add checklist item" value={label} onChange={(e) => setLabel(e.target.value)} />
          <button className="btn-outline">Add</button>
        </form>
      )}
    </div>
  );
}

function Subtasks({ task, onOpen }: { task: Task; onOpen: (t: Task) => void }) {
  const rows = useRows<Task>('tasks');
  const { create } = useMutate();
  const [title, setTitle] = useState('');
  const subs = (rows ?? []).filter((t) => t.parent_task_id === task.id);
  return (
    <div className="space-y-2">
      {subs.map((s) => <TaskCard key={s.id} t={s} onOpen={onOpen} compact />)}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return;
        void create('tasks', { title: title.trim(), parent_task_id: task.id, workspace: task.workspace, org_id: task.org_id, project_id: task.project_id, priority: task.priority, status: 'todo', npd_project_id: task.npd_project_id, assignee_id: task.workspace === 'work' ? task.assignee_id : null });
        setTitle(''); }}>
        <input className="input" placeholder="Add subtask" value={title} onChange={(e) => setTitle(e.target.value)} />
        <button className="btn-outline">Add</button>
      </form>
    </div>
  );
}

function Dependencies({ task }: { task: Task }) {
  const tasks = useRows<Task>('tasks');
  const deps = useRows<Row<'task_dependencies'>>('task_dependencies');
  const { create, remove } = useMutate();
  const [pick, setPick] = useState('');
  const mine = (deps ?? []).filter((d) => d.task_id === task.id);
  const byId = new Map((tasks ?? []).map((t) => [t.id, t]));
  const candidates = (tasks ?? []).filter((t) => t.id !== task.id && t.workspace === task.workspace && !mine.some((d) => d.depends_on_id === t.id));
  return (
    <div className="space-y-2 text-sm">
      {mine.length === 0 && <p className="muted">No dependencies.</p>}
      {mine.map((d) => { const o = byId.get(d.depends_on_id); return (
        <div key={d.id} className="flex items-center gap-2"><span className="flex-1">Waits for: <b>{o?.title ?? 'Hidden task'}</b> {o && <Badge color={statusColor[o.status]}>{TASK_STATUS_LABEL[o.status]}</Badge>}</span>
          <button className="text-xs text-coral" onClick={() => void remove('task_dependencies', d.id)}>Remove</button></div>); })}
      <div className="flex gap-2">
        <select className="input" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Depends on"><option value="">Choose a task this one depends on…</option>
          {candidates.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
        <button className="btn-outline" disabled={!pick} onClick={() => { void create('task_dependencies', { task_id: task.id, depends_on_id: pick }); setPick(''); }}>Add</button>
      </div>
    </div>
  );
}

function Collaborators({ task, editable }: { task: Task; editable: boolean }) {
  const rows = useRows<Row<'task_collaborators'>>('task_collaborators');
  const deptRows = useRows<Row<'task_departments'>>('task_departments');
  const { create, remove } = useMutate();
  const { orgMembers, personName, departments } = useMe();
  const collab = (rows ?? []).filter((c) => c.task_id === task.id);
  const depts = (deptRows ?? []).filter((c) => c.task_id === task.id);
  return (
    <div className="space-y-3 text-sm">
      <div><div className="label">Collaborators</div>
        <div className="flex flex-wrap gap-1.5">{orgMembers.map((m) => { const c = collab.find((x) => x.user_id === m.user_id); return (
          <button key={m.user_id} disabled={!editable} className={cx('chip border', c ? 'border-blue bg-blue-soft' : 'border-border')}
            onClick={() => void (c ? remove('task_collaborators', c.id) : create('task_collaborators', { task_id: task.id, user_id: m.user_id }))}>{personName(m.user_id)}</button>); })}</div></div>
      <div><div className="label">Departments involved</div>
        <div className="flex flex-wrap gap-1.5">{departments.map((d) => { const c = depts.find((x) => x.department_id === d.id); return (
          <button key={d.id} disabled={!editable} className={cx('chip border', c ? 'border-lavender bg-lavender-soft' : 'border-border')}
            onClick={() => void (c ? remove('task_departments', c.id) : create('task_departments', { task_id: task.id, department_id: d.id }))}>{d.name}</button>); })}</div></div>
    </div>
  );
}

export function TaskDetail({ task, onClose, onOpen }: { task: Task | null; onClose: () => void; onOpen: (t: Task) => void }) {
  const ctx = useTaskContext();
  const { update, remove, setStatus } = useTaskActions();
  const [tab, setTab] = useState<'details' | 'checklist' | 'subtasks' | 'links' | 'comments' | 'files'>('details');
  if (!task) return null;
  const perm = canManageTask({ userId: ctx.me.user.id, role: ctx.me.role, task });
  const fields = taskFields(task.workspace, ctx, perm);
  const tabs = [
    { id: 'details' as const, label: 'Details' }, { id: 'checklist' as const, label: 'Checklist' }, { id: 'subtasks' as const, label: 'Subtasks' },
    { id: 'links' as const, label: task.workspace === 'work' ? 'People & dependencies' : 'Dependencies' },
    { id: 'comments' as const, label: 'Comments' }, { id: 'files' as const, label: 'Files' },
  ];
  return (
    <Modal open onClose={onClose} title={task.workspace === 'work' ? 'Work task' : 'Personal task'} wide>
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-4" />
      {tab === 'details' && (
        <EntityForm key={task.id + task.version} fields={fields} initial={toFormValues(task)} schema={perm.manage ? taskSchema : undefined}
          extraValidate={(v) => (v.recur_freq && !v.due_date && !v.start_date ? { due_date: 'Recurring tasks need a start or due date' } : ({} as Record<string, string>))}
          onSubmit={async (v) => {
            const values = fromFormValues(v) as Record<string, unknown>;
            const patch = perm.manage ? values : { status: values.status, actual_min: values.actual_min, notes: values.notes };
            const changed = Object.fromEntries(Object.entries(patch).filter(([k, val]) => JSON.stringify(val ?? null) !== JSON.stringify((task as Record<string, unknown>)[k] ?? null)));
            if (changed.status && changed.status !== task.status) { const { status, ...rest } = changed; if (Object.keys(rest).length) await update('tasks', task.id, rest); await setStatus({ ...task, ...rest } as Task, String(status)); }
            else if (Object.keys(changed).length) await update('tasks', task.id, changed);
            onClose();
          }}>
          {() => (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              {task.npd_project_id && <span className="chip bg-lavender-soft">NPD stage {task.npd_stage}</span>}
              {task.completed_at && <span>Completed {fmtDate(task.completed_at.slice(0, 10))}</span>}
              {perm.manage && <button type="button" className="ml-auto text-coral" onClick={async () => { await remove('tasks', task.id); onClose(); }}>Delete task</button>}
            </div>
          )}
        </EntityForm>
      )}
      {tab === 'checklist' && <Checklist task={task} editable={perm.progress} />}
      {tab === 'subtasks' && <Subtasks task={task} onOpen={onOpen} />}
      {tab === 'links' && <div className="space-y-5"><Dependencies task={task} />{task.workspace === 'work' && <Collaborators task={task} editable={perm.manage} />}</div>}
      {tab === 'comments' && <Comments entityType="task" entityId={task.id} orgId={task.org_id} />}
      {tab === 'files' && <Attachments entityType="task" entityId={task.id} orgId={task.org_id} />}
    </Modal>
  );
}

export function NewTaskModal({ open, onClose, workspace, defaults }: { open: boolean; onClose: () => void; workspace: 'personal' | 'work'; defaults?: Partial<Task> }) {
  const ctx = useTaskContext();
  const { create } = useMutate();
  const fields = useMemo(() => taskFields(workspace, ctx, { manage: true, progress: true }), [workspace, ctx]);
  if (!open) return null;
  if (workspace === 'work' && !ctx.me.org) return <Modal open onClose={onClose} title="New work task"><p className="text-sm">Join or create an organization to add work tasks.</p></Modal>;
  return (
    <Modal open onClose={onClose} title={workspace === 'work' ? 'New work task' : 'New personal task'} wide>
      <EntityForm fields={fields} schema={taskSchema}
        initial={toFormValues({ workspace, org_id: workspace === 'work' ? ctx.me.org!.id : null, priority: 'medium', status: 'todo',
          assignee_id: workspace === 'work' ? ctx.me.user.id : null, ...defaults })}
        onSubmit={async (v) => { await create('tasks', { ...fromFormValues(v), workspace, org_id: workspace === 'work' ? ctx.me.org!.id : null }); onClose(); }}
        onCancel={onClose} submitLabel="Create task" />
    </Modal>
  );
}

export function QuickAdd({ workspace, onAdded }: { workspace: 'personal' | 'work'; onAdded?: () => void }) {
  const { create } = useMutate();
  const { org, user } = useMe();
  const [title, setTitle] = useState('');
  const [due, setDue] = useState<string>(today());
  const [priority, setPriority] = useState('medium');
  const disabled = workspace === 'work' && !org;
  return (
    <form className="flex flex-wrap gap-2" onSubmit={async (e) => {
      e.preventDefault(); if (!title.trim() || disabled) return;
      await create('tasks', { title: title.trim(), workspace, org_id: workspace === 'work' ? org!.id : null, priority, status: 'todo', due_date: due || null, assignee_id: workspace === 'work' ? user.id : null });
      setTitle(''); onAdded?.();
    }}>
      <input className="input min-w-48 flex-1" placeholder={disabled ? 'Join an organization to add work tasks' : `Add a ${workspace} task and press Enter`} value={title} onChange={(e) => setTitle(e.target.value)} disabled={disabled} aria-label="New task title" />
      <input className="input w-40" type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
      <select className="input w-28" value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority">{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}</select>
      <button className="btn-primary" disabled={disabled || !title.trim()}><Flag size={14} /> Add</button>
    </form>
  );
}
