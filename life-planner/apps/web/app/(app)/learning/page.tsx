'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { addDays } from 'date-fns';
import { learningSchema, parseDateKey, toDateKey, today, type Row } from '@lp/core';
import { useMutate, useRows } from '@/lib/app-context';
import { fmtDate, label } from '@/lib/format';
import { CrudModal } from '@/components/crud';
import { opts } from '@/components/form';
import { Badge, Card, Empty, Modal, PageHeader, Progress, Spinner, Stat } from '@/components/ui';

type LP = Row<'learning_projects'>;
type LS = Row<'learning_sessions'>;
const KINDS = ['course', 'skill', 'certification', 'program', 'other'] as const;
const STATUSES = ['planned', 'active', 'completed', 'paused', 'cancelled'] as const;

export default function LearningPage() {
  const projects = useRows<LP>('learning_projects');
  const sessions = useRows<LS>('learning_sessions');
  const goals = useRows<Row<'goals'>>('goals');
  const { create } = useMutate();
  const [edit, setEdit] = useState<LP | 'new' | null>(null);
  const [log, setLog] = useState<{ p: LP; minutes: string; date: string; note: string } | null>(null);
  if (!projects || !sessions) return <Spinner />;
  const t = today();
  const hours = (id: string) => Math.round((sessions.filter((s) => s.project_id === id).reduce((a, s) => a + s.minutes, 0) / 60) * 10) / 10;
  const active = projects.filter((p) => p.status === 'active');
  const monthMin = sessions.filter((s) => s.session_date.startsWith(t.slice(0, 7))).reduce((a, s) => a + s.minutes, 0);
  const order = (p: LP) => STATUSES.indexOf(p.status as (typeof STATUSES)[number]);
  return (
    <div>
      <PageHeader title="Learning" subtitle="Courses, skills, certifications and programs (e.g. MBA)." actions={<button className="btn-primary" onClick={() => setEdit('new')}><Plus size={14} /> Learning project</button>} />
      <div className="mb-4 grid grid-cols-3 gap-3"><Stat label="Active" value={active.length} tone="blue" /><Stat label="Hours this month" value={Math.round((monthMin / 60) * 10) / 10} tone="green" />
        <Stat label="Due in 30 days" value={active.filter((p) => p.deadline && p.deadline >= t && p.deadline <= toDateKey(addDays(parseDateKey(t), 30))).length} tone="coral" /></div>
      {!projects.length ? <Empty title="Nothing to learn yet?" hint="Track courses and skills with target hours and deadlines." /> : (
        <div className="grid gap-3 sm:grid-cols-2">{[...projects].sort((a, b) => order(a) - order(b)).map((p) => { const h = hours(p.id); return (
          <Card key={p.id}><button className="block w-full text-left" onClick={() => setEdit(p)}>
            <div className="flex items-center gap-2"><b className="flex-1">{p.title}</b><Badge>{label(p.kind)}</Badge><Badge color={p.status === 'active' ? '#7FC8A9' : undefined}>{label(p.status)}</Badge></div>
            <div className="text-xs text-muted">{p.provider}{p.deadline ? ` · due ${fmtDate(p.deadline)}` : ''}{p.deadline && p.deadline < t && p.status !== 'completed' ? ' · overdue' : ''}</div>
            <Progress value={Number(p.progress_pct)} className="mt-2" /><div className="mt-1 text-xs text-muted">{Number(p.progress_pct)}% · {h}{p.target_hours ? ` / ${Number(p.target_hours)}` : ''} hours</div></button>
            {p.status === 'active' && <button className="btn-outline mt-3 w-full" onClick={() => setLog({ p, minutes: '', date: t, note: '' })}>Log study session</button>}</Card>); })}</div>)}
      <CrudModal entity="learning_projects" title="learning project" schema={learningSchema} value={edit} onClose={() => setEdit(null)} defaults={{ kind: 'course', status: 'active', progress_pct: 0, start_date: t }}
        fields={[{ name: 'title', label: 'Title', type: 'text', required: true, span: 2 }, { name: 'kind', label: 'Type', type: 'select', required: true, options: opts(KINDS) }, { name: 'status', label: 'Status', type: 'select', required: true, options: opts(STATUSES) },
          { name: 'provider', label: 'Provider', type: 'text' }, { name: 'target_hours', label: 'Target hours', type: 'number', min: 0 }, { name: 'start_date', label: 'Start', type: 'date' }, { name: 'deadline', label: 'Deadline', type: 'date' },
          { name: 'progress_pct', label: 'Progress %', type: 'number', min: 0, max: 100, required: true }, { name: 'goal_id', label: 'Linked goal', type: 'select', options: (goals ?? []).map((g) => ({ value: g.id, label: g.title })) },
          { name: 'notes', label: 'Notes', type: 'textarea', span: 2 }]} />
      <Modal open={!!log} onClose={() => setLog(null)} title={log ? `Study session — ${log.p.title}` : ''}>
        {log && <div className="space-y-3"><div className="grid grid-cols-2 gap-2">
          <label className="label">Minutes<input className="input" type="number" min={1} value={log.minutes} onChange={(e) => setLog({ ...log, minutes: e.target.value })} autoFocus /></label>
          <label className="label">Date<input className="input" type="date" max={t} value={log.date} onChange={(e) => setLog({ ...log, date: e.target.value })} /></label></div>
          <input className="input" placeholder="What did you cover?" value={log.note} onChange={(e) => setLog({ ...log, note: e.target.value })} />
          <div className="text-right"><button className="btn-primary" disabled={!(Number(log.minutes) > 0 && Number.isInteger(Number(log.minutes)))} onClick={async () => { await create('learning_sessions', { project_id: log.p.id, minutes: Number(log.minutes), session_date: log.date, note: log.note || null }); setLog(null); }}>Save</button></div></div>}
      </Modal>
    </div>
  );
}
