'use client';
import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { GOAL_CATEGORIES, GOAL_STATUSES, PRIORITIES, PRIORITY_LABEL, goalHealth, goalProgress, goalSchema, goalSummary, today, type Goal, type GoalMilestone, type Task } from '@lp/core';
import { useMutate, useRows } from '@/lib/app-context';
import { fmtDate, label } from '@/lib/format';
import { CrudModal } from '@/components/crud';
import { opts, type FieldSpec } from '@/components/form';
import { Badge, Card, Empty, PageHeader, Progress, Spinner, Stat, cx } from '@/components/ui';

const fields: FieldSpec[] = [
  { name: 'title', label: 'Goal', type: 'text', required: true, span: 2 },
  { name: 'description', label: 'Description', type: 'textarea', rows: 2 },
  { name: 'category', label: 'Category', type: 'select', required: true, options: opts(GOAL_CATEGORIES) },
  { name: 'status', label: 'Status', type: 'select', required: true, options: opts(GOAL_STATUSES) },
  { name: 'priority', label: 'Priority', type: 'select', required: true, options: opts(PRIORITIES, PRIORITY_LABEL) },
  { name: 'start_date', label: 'Start date', type: 'date' }, { name: 'target_date', label: 'Target date', type: 'date' },
  { name: 'target_value', label: 'Target value (optional)', type: 'number', min: 0, hint: 'Leave empty to measure progress by milestones' },
  { name: 'current_value', label: 'Current value', type: 'number', min: 0 }, { name: 'unit', label: 'Unit', type: 'text', placeholder: 'e.g. EGP, kg, books' },
  { name: 'notes', label: 'Notes', type: 'textarea', rows: 2 },
];
const HEALTH: Record<string, { text: string; color: string }> = {
  completed: { text: 'Completed', color: '#7FC8A9' }, overdue: { text: 'Overdue', color: '#E76F6F' }, approaching: { text: 'Deadline approaching', color: '#F4A261' },
  on_track: { text: 'On track', color: '#6B8AFD' }, behind: { text: 'Behind schedule', color: '#F4A261' }, no_deadline: { text: 'No deadline', color: '#9AA3B8' }, inactive: { text: 'Paused', color: '#9AA3B8' },
};

function Milestones({ goal, all }: { goal: Goal; all: GoalMilestone[] }) {
  const { create, update, remove } = useMutate();
  const [f, setF] = useState({ title: '', kind: 'milestone', due: '' });
  const list = all.filter((m) => m.goal_id === goal.id).sort((a, b) => a.sort_order - b.sort_order);
  return (
    <div className="mt-3 space-y-1">
      {list.map((m) => <label key={m.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={m.is_done} onChange={() => void update('goal_milestones', m.id, { is_done: !m.is_done, done_at: m.is_done ? null : new Date().toISOString() })} />
        <span className={cx('flex-1', m.is_done && 'line-through text-muted')}>{m.kind === 'action_step' ? '→ ' : '◆ '}{m.title}</span><span className="text-xs text-muted">{fmtDate(m.due_date, 'd MMM')}</span>
        <button className="text-xs text-coral" onClick={(e) => { e.preventDefault(); void remove('goal_milestones', m.id); }}>×</button></label>)}
      <form className="flex flex-wrap gap-1.5" onSubmit={(e) => { e.preventDefault(); if (!f.title.trim()) return; void create('goal_milestones', { goal_id: goal.id, title: f.title.trim(), kind: f.kind, due_date: f.due || null, sort_order: list.length }); setF({ ...f, title: '' }); }}>
        <input className="input flex-1 py-1" placeholder="Add milestone or action step" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <select className="input w-32 py-1" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} aria-label="Kind"><option value="milestone">Milestone</option><option value="action_step">Action step</option></select>
        <input type="date" className="input w-36 py-1" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} aria-label="Due" /><button className="btn-outline py-1">Add</button></form>
    </div>
  );
}

export default function GoalsPage() {
  const goals = useRows<Goal>('goals');
  const ms = useRows<GoalMilestone>('goal_milestones');
  const tasks = useRows<Task>('tasks');
  const { update } = useMutate();
  const [edit, setEdit] = useState<Goal | 'new' | null>(null);
  const [cat, setCat] = useState('');
  const [status, setStatus] = useState('');
  const on = today();
  const sum = useMemo(() => goalSummary(goals ?? [], on, ms ?? []), [goals, ms, on]);
  if (!goals || !ms) return <Spinner />;
  const list = goals.filter((g) => (!cat || g.category === cat) && (!status || g.status === status));
  return (
    <div>
      <PageHeader title="Goals" subtitle="Long-term goals with milestones, action steps and linked tasks."
        actions={<><select className="input w-44" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category"><option value="">All categories</option>{GOAL_CATEGORIES.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select>
          <select className="input w-36" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">Any status</option>{GOAL_STATUSES.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select>
          <button className="btn-primary" onClick={() => setEdit('new')}><Plus size={14} /> Goal</button></>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Active" value={sum.active} tone="blue" /><Stat label="Completed" value={sum.completed} tone="green" /><Stat label="Overdue" value={sum.overdue} tone={sum.overdue ? 'coral' : 'yellow'} />
        <Stat label="Achievement rate" value={`${sum.achievementRate}%`} tone="lavender" /><Stat label="Average progress" value={`${sum.averageProgress}%`} tone="yellow" />
      </div>
      {!list.length ? <Empty title="No goals yet" hint="Set a goal for career, finance, family, health, faith or learning." /> : (
        <div className="grid gap-3 md:grid-cols-2">{list.map((g) => { const p = goalProgress(g, ms); const h = HEALTH[goalHealth(g, on, ms)]!; const linked = (tasks ?? []).filter((t) => t.goal_id === g.id); return (
          <Card key={g.id}>
            <div className="flex items-start gap-2"><button className="flex-1 text-left" onClick={() => setEdit(g)}><div className="font-semibold">{g.title}</div>
              <div className="text-xs text-muted">{label(g.category)} · {PRIORITY_LABEL[g.priority]} · {g.target_date ? `by ${fmtDate(g.target_date)}` : 'no deadline'}</div></button><Badge color={h.color}>{h.text}</Badge></div>
            <div className="mt-3 flex items-center gap-2"><Progress value={p} /><span className="w-10 text-right text-sm font-semibold">{p}%</span></div>
            {g.target_value ? <div className="mt-1 flex items-center gap-2 text-xs text-muted">{g.current_value} / {g.target_value} {g.unit}
              <input type="number" className="input ml-auto w-24 py-0.5 text-xs" defaultValue={g.current_value} aria-label="Current value"
                onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v !== Number(g.current_value)) void update('goals', g.id, { current_value: v }); }} /></div> : null}
            {linked.length > 0 && <div className="mt-1 text-xs text-muted">{linked.filter((t) => t.status === 'completed').length}/{linked.length} linked tasks done</div>}
            <Milestones goal={g} all={ms} />
          </Card>); })}</div>)}
      <CrudModal entity="goals" title="goal" fields={fields} schema={goalSchema} value={edit} onClose={() => setEdit(null)} wide
        defaults={{ category: 'personal_development', status: 'active', priority: 'medium', current_value: 0, start_date: on }} />
    </div>
  );
}

