'use client';
import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lightbulb, Plus } from 'lucide-react';
import {
  PRIORITIES, PRIORITY_LABEL, TASK_STATUSES, TASK_STATUS_LABEL, filterView, sortTasks, suggestions, today,
  type Task, type TaskSort, type TaskView,
} from '@lp/core';
import { useMutate, useRows } from '@/lib/app-context';
import { exportCsv, table } from '@/lib/reports';
import { NewTaskModal, QuickAdd, TaskCard, TaskDetail, useTaskContext } from '@/components/tasks';
import { CalendarView, KanbanView, TableView, TimelineView, WeeklyView } from '@/components/task-views';
import { Empty, PageHeader, Segmented, Spinner, Tabs } from '@/components/ui';

type View = TaskView | 'kanban' | 'calendar' | 'weekly' | 'timeline' | 'table';
type Ws = 'personal' | 'work' | 'combined';
const VIEWS: { id: View; label: string }[] = [
  { id: 'my_day', label: 'My Day' }, { id: 'upcoming', label: 'Upcoming' }, { id: 'overdue', label: 'Overdue' }, { id: 'all', label: 'All' },
  { id: 'kanban', label: 'Kanban' }, { id: 'table', label: 'List' }, { id: 'calendar', label: 'Calendar' }, { id: 'weekly', label: 'Weekly' },
  { id: 'timeline', label: 'Timeline' }, { id: 'completed', label: 'Completed' },
];

function TasksPage() {
  const params = useSearchParams();
  const router = useRouter();
  const all = useRows<Task>('tasks');
  const ctx = useTaskContext();
  const { user, org, orgMembers, personName } = ctx.me;
  const { update } = useMutate();
  const [ws, setWs] = useState<Ws>((params.get('ws') as Ws) || 'combined');
  const [view, setView] = useState<View>((params.get('view') as View) || 'my_day');
  const [sort, setSort] = useState<TaskSort>('priority');
  const [q, setQ] = useState('');
  const [f, setF] = useState({ priority: '', status: '', project: '', category: '', assignee: '' });
  const qOpen = params.get('open');
  const [openState, setOpenId] = useState<{ q: string | null; id: string | null }>({ q: qOpen, id: qOpen });
  // a new ?open= in the URL wins over the locally opened task
  const openId = openState.q === qOpen ? openState.id : qOpen;
  const [newTask, setNewTask] = useState<{ ws: 'personal' | 'work'; due?: string } | null>(null);
  const [showSug, setShowSug] = useState(false);

  const on = today();
  const scoped = useMemo(() => (all ?? []).filter((t) => !t.parent_task_id || view === 'all' || view === 'table')
    .filter((t) => ws === 'combined' || t.workspace === ws)
    .filter((t) => t.workspace === 'personal' || !org || t.org_id === org.id), [all, ws, org, view]);
  const filtered = useMemo(() => {
    const base = ['kanban', 'calendar', 'weekly', 'timeline', 'table'].includes(view) ? scoped.filter((t) => view === 'table' || t.status !== 'cancelled') : filterView(scoped, view as TaskView, on, user.id);
    const nq = q.trim().toLowerCase();
    return sortTasks(base.filter((t) => (!f.priority || t.priority === f.priority) && (!f.status || t.status === f.status) && (!f.project || t.project_id === f.project)
      && (!f.category || t.category_id === f.category) && (!f.assignee || t.assignee_id === f.assignee)
      && (!nq || t.title.toLowerCase().includes(nq) || (t.description ?? '').toLowerCase().includes(nq))), sort);
  }, [scoped, view, on, user.id, q, f, sort]);
  const sug = useMemo(() => suggestions(scoped, on, { userId: user.id }), [scoped, on, user.id]);
  const open = (all ?? []).find((t) => t.id === openId) ?? null;
  const setOpen = (t: Task | null) => { setOpenId({ q: qOpen, id: t?.id ?? null }); if (!t && params.get('open')) router.replace('/tasks'); };

  const doExport = () => exportCsv(`tasks-${on}`, table('Tasks', filtered, [
    { header: 'Title', value: (t) => t.title }, { header: 'Workspace', value: (t) => t.workspace }, { header: 'Status', value: (t) => TASK_STATUS_LABEL[t.status] },
    { header: 'Priority', value: (t) => PRIORITY_LABEL[t.priority] }, { header: 'Start', value: (t) => t.start_date }, { header: 'Due', value: (t) => t.due_date },
    { header: 'Assignee', value: (t) => (t.workspace === 'work' ? personName(t.assignee_id) : '') }, { header: 'Project', value: (t) => ctx.projects.find((p) => p.id === t.project_id)?.name },
    { header: 'Estimated min', value: (t) => t.duration_min }, { header: 'Actual min', value: (t) => t.actual_min }, { header: 'Completed at', value: (t) => t.completed_at },
  ]));

  if (!all) return <Spinner />;
  return (
    <div>
      <PageHeader title="My Tasks" subtitle="Personal and work tasks in one place — personal items are never visible to your organization."
        actions={<>
          <Segmented value={ws} onChange={setWs} options={[{ id: 'personal', label: 'Personal' }, { id: 'work', label: 'Work' }, { id: 'combined', label: 'Combined' }]} />
          <button className="btn-outline" onClick={doExport}>Export CSV</button>
          <button className="btn-outline" onClick={() => setShowSug(!showSug)}><Lightbulb size={15} /> Suggestions{sug.length ? ` (${sug.length})` : ''}</button>
          <button className="btn-primary" onClick={() => setNewTask({ ws: ws === 'work' ? 'work' : 'personal' })}><Plus size={15} /> New task</button>
        </>} />
      <div className="card mb-4"><QuickAdd workspace={ws === 'work' ? 'work' : 'personal'} /></div>
      {showSug && (
        <div className="card mb-4 space-y-2">
          <div className="text-sm font-semibold">Smart suggestions <span className="font-normal text-muted">— nothing changes unless you accept it</span></div>
          {!sug.length && <p className="muted">All clear. No suggestions right now.</p>}
          {sug.map((s, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl bg-surface-2 p-2 text-sm">
              <span className="flex-1">{s.message}</span>
              <button className="btn-ghost text-xs" onClick={() => { setView('all'); setQ(''); }}>Review</button>
              {s.proposal && <button className="btn-outline text-xs" onClick={() => void update('tasks', s.proposal!.taskId, { [s.proposal!.field]: s.proposal!.value })}>
                Move “{all.find((t) => t.id === s.proposal!.taskId)?.title}” to {String(s.proposal.value)}</button>}
            </div>
          ))}
        </div>
      )}
      <Tabs tabs={VIEWS} value={view} onChange={setView} className="mb-3" />
      <div className="mb-4 flex flex-wrap gap-2">
        <input className="input w-48" placeholder="Filter by text" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter by text" />
        <select className="input w-32" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })} aria-label="Priority filter"><option value="">Any priority</option>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}</select>
        <select className="input w-36" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} aria-label="Status filter"><option value="">Any status</option>{TASK_STATUSES.map((s) => <option key={s} value={s}>{TASK_STATUS_LABEL[s]}</option>)}</select>
        <select className="input w-40" value={f.project} onChange={(e) => setF({ ...f, project: e.target.value })} aria-label="Project filter"><option value="">Any project</option>{ctx.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        {ws !== 'work' && <select className="input w-36" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} aria-label="Category filter"><option value="">Any category</option>{ctx.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
        {ws !== 'personal' && org && <select className="input w-40" value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })} aria-label="Assignee filter"><option value="">Anyone</option>{orgMembers.map((m) => <option key={m.user_id} value={m.user_id}>{personName(m.user_id)}</option>)}</select>}
        <select className="input w-40" value={sort} onChange={(e) => setSort(e.target.value as TaskSort)} aria-label="Sort">
          {(['priority', 'deadline', 'created', 'project', 'category', 'assignee'] as TaskSort[]).map((s) => <option key={s} value={s}>Sort: {s}</option>)}</select>
      </div>

      {view === 'kanban' ? <KanbanView tasks={filtered} onOpen={setOpen} />
        : view === 'calendar' ? <CalendarView tasks={filtered} onOpen={setOpen} onAddOn={(d) => setNewTask({ ws: ws === 'work' ? 'work' : 'personal', due: d })} />
        : view === 'weekly' ? <WeeklyView tasks={filtered} onOpen={setOpen} />
        : view === 'timeline' ? <TimelineView tasks={filtered} onOpen={setOpen} />
        : view === 'table' ? <TableView tasks={filtered} onOpen={setOpen} />
        : filtered.length ? <div className="space-y-2">{filtered.map((t) => <TaskCard key={t.id} t={t} onOpen={setOpen} />)}</div>
        : <Empty title={view === 'my_day' ? 'Nothing planned for today' : 'No tasks here'} hint="Use quick add above, or plan your day in the Daily Planner." />}

      <TaskDetail task={open} onClose={() => setOpen(null)} onOpen={setOpen} />
      <NewTaskModal open={!!newTask} onClose={() => setNewTask(null)} workspace={newTask?.ws ?? 'personal'} defaults={newTask?.due ? { due_date: newTask.due } : undefined} />
    </div>
  );
}

export default function Page() { return <Suspense fallback={<Spinner />}><TasksPage /></Suspense>; }
