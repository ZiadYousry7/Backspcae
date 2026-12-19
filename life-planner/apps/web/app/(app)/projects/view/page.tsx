'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Pencil, Plus } from 'lucide-react';
import { PRIORITY_LABEL, isOverdue, priorityColor, today, type Project, type Row, type Task } from '@lp/core';
import { useMutate, useRow, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, label, money } from '@/lib/format';
import { ProjectModal } from '@/components/projects';
import { NewTaskModal, TaskDetail } from '@/components/tasks';
import { KanbanView, TableView, TimelineView } from '@/components/task-views';
import { Attachments, Comments } from '@/components/collab';
import { Badge, Card, Confirm, Empty, PageHeader, Progress, Spinner, Stat, Tabs, cx } from '@/components/ui';

type Milestone = Row<'project_milestones'>;
type Member = Row<'project_members'>;

function Milestones({ project, editable }: { project: Project; editable: boolean }) {
  const rows = useRows<Milestone>('project_milestones');
  const { create, update, remove } = useMutate();
  const [title, setTitle] = useState(''); const [due, setDue] = useState('');
  const list = (rows ?? []).filter((m) => m.project_id === project.id).sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''));
  return (
    <div className="space-y-2">
      {!list.length && <p className="muted">No milestones yet.</p>}
      {list.map((m) => (
        <div key={m.id} className="flex items-center gap-2 rounded-xl border border-border p-2 text-sm">
          <input type="checkbox" checked={m.is_done} disabled={!editable} onChange={() => void update('project_milestones', m.id, { is_done: !m.is_done, done_at: m.is_done ? null : new Date().toISOString() })} aria-label="Done" />
          <span className={cx('flex-1', m.is_done && 'line-through text-muted')}>{m.title}</span>
          <span className={cx('text-xs', !m.is_done && m.due_date && m.due_date < today() ? 'font-semibold text-coral' : 'text-muted')}>{fmtDate(m.due_date)}</span>
          {editable && <button className="text-xs text-coral" onClick={() => void remove('project_milestones', m.id)}>Remove</button>}
        </div>
      ))}
      {editable && <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return; void create('project_milestones', { project_id: project.id, title: title.trim(), due_date: due || null, sort_order: list.length }); setTitle(''); setDue(''); }}>
        <input className="input flex-1" placeholder="Milestone" value={title} onChange={(e) => setTitle(e.target.value)} /><input type="date" className="input w-40" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Milestone due" /><button className="btn-outline">Add</button></form>}
    </div>
  );
}

function Members({ project, editable }: { project: Project; editable: boolean }) {
  const rows = useRows<Member>('project_members');
  const { create, update, remove } = useMutate();
  const { orgMembers, personName } = useMe();
  const list = (rows ?? []).filter((m) => m.project_id === project.id);
  const [pick, setPick] = useState('');
  return (
    <div className="space-y-2 text-sm">
      <p className="muted">Members see this project and its tasks. Other organization members do not, unless they are managers.</p>
      {list.map((m) => (
        <div key={m.id} className="flex items-center gap-2 rounded-xl border border-border p-2">
          <span className="flex-1 font-medium">{personName(m.user_id)}</span>
          <select className="input w-32" value={m.role} disabled={!editable} onChange={(e) => void update('project_members', m.id, { role: e.target.value })} aria-label="Project role">
            {['manager', 'member', 'viewer'].map((r) => <option key={r} value={r}>{label(r)}</option>)}</select>
          {editable && <button className="text-xs text-coral" onClick={() => void remove('project_members', m.id)}>Remove</button>}
        </div>
      ))}
      {editable && <div className="flex gap-2"><select className="input" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Add member"><option value="">Add a member…</option>
        {orgMembers.filter((m) => !list.some((x) => x.user_id === m.user_id)).map((m) => <option key={m.user_id} value={m.user_id}>{personName(m.user_id)}</option>)}</select>
        <button className="btn-outline" disabled={!pick} onClick={() => { void create('project_members', { project_id: project.id, org_id: project.org_id, user_id: pick, role: 'member' }); setPick(''); }}>Add</button></div>}
    </div>
  );
}

function ProjectView() {
  const id = useSearchParams().get('id');
  const project = useRow<Project>('projects', id);
  const tasks = useRows<Task>('tasks');
  const { user, role, personName } = useMe();
  const { remove } = useMutate();
  const [tab, setTab] = useState<'overview' | 'board' | 'list' | 'timeline' | 'milestones' | 'members' | 'comments' | 'files'>('overview');
  const [edit, setEdit] = useState(false); const [newTask, setNewTask] = useState(false); const [openId, setOpenId] = useState<string | null>(null);
  const list = useMemo(() => (tasks ?? []).filter((t) => t.project_id === id), [tasks, id]);
  if (project === undefined || !tasks) return <Spinner />;
  if (!project) return <Empty title="Project not found" hint="It may have been deleted, or you no longer have access." action={<Link className="btn-outline" href="/projects">Back to projects</Link>} />;
  const editable = project.owner_id === user.id || project.project_owner_id === user.id || role === 'owner' || role === 'manager';
  const live = list.filter((t) => t.status !== 'cancelled');
  const done = live.filter((t) => t.status === 'completed').length;
  const overdue = live.filter((t) => isOverdue(t, today())).length;
  const actual = live.reduce((s, t) => s + (t.actual_min ?? 0), 0); const est = live.reduce((s, t) => s + (t.duration_min ?? 0), 0);
  const tabs = [{ id: 'overview' as const, label: 'Overview' }, { id: 'board' as const, label: 'Board' }, { id: 'list' as const, label: 'List' }, { id: 'timeline' as const, label: 'Timeline' },
    { id: 'milestones' as const, label: 'Milestones' }, ...(project.workspace === 'work' ? [{ id: 'members' as const, label: 'Members' }] : []),
    { id: 'comments' as const, label: 'Comments' }, { id: 'files' as const, label: 'Files' }];
  const open = list.find((t) => t.id === openId) ?? null;
  return (
    <div>
      <Link href="/projects" className="mb-2 inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft size={14} /> Projects</Link>
      <PageHeader title={project.name} subtitle={<>{project.workspace === 'work' ? 'Work project' : 'Personal project'} · {label(project.status)} · <Badge color={priorityColor[project.priority]}>{PRIORITY_LABEL[project.priority]}</Badge></>}
        actions={<>{editable && <button className="btn-outline" onClick={() => setEdit(true)}><Pencil size={14} /> Edit</button>}
          <button className="btn-primary" onClick={() => setNewTask(true)}><Plus size={14} /> Task</button>
          {editable && <Confirm message="Delete this project? Its tasks stay but lose the project link." onConfirm={async () => { await remove('projects', project.id); location.assign('/projects'); }} />}</>} />
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-4" />
      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="grid grid-cols-2 gap-3 lg:col-span-2">
            <Stat label="Completion" value={`${live.length ? Math.round((done / live.length) * 100) : 0}%`} hint={`${done}/${live.length} tasks`} tone="green" />
            <Stat label="Overdue" value={overdue} tone={overdue ? 'coral' : 'yellow'} />
            <Stat label="Time (actual / estimated)" value={`${Math.round(actual / 60)}h / ${Math.round(est / 60)}h`} tone="blue" />
            <Stat label="Budget" value={money(project.budget_minor, project.currency)} tone="lavender" />
            <div className="col-span-2"><Progress value={live.length ? (done / live.length) * 100 : 0} /></div>
          </div>
          <Card title="Details"><dl className="space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Start</dt><dd>{fmtDate(project.start_date)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Deadline</dt><dd>{fmtDate(project.deadline)}</dd></div>
            {project.workspace === 'work' && <div className="flex justify-between"><dt className="text-muted">Owner</dt><dd>{personName(project.project_owner_id)}</dd></div>}
          </dl>{project.objective && <p className="mt-3 text-sm"><b>Objective:</b> {project.objective}</p>}{project.description && <p className="mt-2 whitespace-pre-wrap text-sm">{project.description}</p>}</Card>
        </div>
      )}
      {tab === 'board' && <KanbanView tasks={list} onOpen={(t) => setOpenId(t.id)} />}
      {tab === 'list' && <TableView tasks={list} onOpen={(t) => setOpenId(t.id)} />}
      {tab === 'timeline' && <TimelineView tasks={list} onOpen={(t) => setOpenId(t.id)} />}
      {tab === 'milestones' && <Card><Milestones project={project} editable={editable} /></Card>}
      {tab === 'members' && <Card><Members project={project} editable={editable} /></Card>}
      {tab === 'comments' && <Card><Comments entityType="project" entityId={project.id} orgId={project.org_id} /></Card>}
      {tab === 'files' && <Card><Attachments entityType="project" entityId={project.id} orgId={project.org_id} /></Card>}
      <ProjectModal open={edit} onClose={() => setEdit(false)} project={project} workspace={project.workspace} />
      <NewTaskModal open={newTask} onClose={() => setNewTask(false)} workspace={project.workspace} defaults={{ project_id: project.id }} />
      <TaskDetail task={open} onClose={() => setOpenId(null)} onOpen={(t) => setOpenId(t.id)} />
    </div>
  );
}
export default function Page() { return <Suspense fallback={<Spinner />}><ProjectView /></Suspense>; }
