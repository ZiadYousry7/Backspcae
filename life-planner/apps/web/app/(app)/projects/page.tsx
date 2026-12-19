'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { PRIORITY_LABEL, isOverdue, priorityColor, today, type Project, type Task } from '@lp/core';
import { useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, label } from '@/lib/format';
import { ProjectModal } from '@/components/projects';
import { Badge, Empty, PageHeader, Progress, Segmented, Spinner } from '@/components/ui';

export default function ProjectsPage() {
  const projects = useRows<Project>('projects');
  const tasks = useRows<Task>('tasks');
  const { org, personName } = useMe();
  const [ws, setWs] = useState<'all' | 'personal' | 'work'>('all');
  const [status, setStatus] = useState('');
  const [modal, setModal] = useState<'personal' | 'work' | null>(null);
  const stats = useMemo(() => {
    const m = new Map<string, { total: number; done: number; overdue: number }>();
    for (const t of tasks ?? []) {
      if (!t.project_id || t.status === 'cancelled') continue;
      const s = m.get(t.project_id) ?? { total: 0, done: 0, overdue: 0 };
      s.total++; if (t.status === 'completed') s.done++; if (isOverdue(t, today())) s.overdue++;
      m.set(t.project_id, s);
    }
    return m;
  }, [tasks]);
  if (!projects) return <Spinner />;
  const list = projects.filter((p) => (ws === 'all' || p.workspace === ws) && (!status || p.status === status) && (p.workspace === 'personal' || p.org_id === org?.id));
  return (
    <div>
      <PageHeader title="Projects" subtitle="Personal projects stay private; work projects are shared with assigned members only."
        actions={<>
          <Segmented value={ws} onChange={setWs} options={[{ id: 'all', label: 'All' }, { id: 'personal', label: 'Personal' }, { id: 'work', label: 'Work' }]} />
          <select className="input w-36" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">Any status</option>{['planning', 'active', 'on_hold', 'completed', 'cancelled'].map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
          <button className="btn-outline" onClick={() => setModal('personal')}><Plus size={15} /> Personal</button>
          {org && <button className="btn-primary" onClick={() => setModal('work')}><Plus size={15} /> Work project</button>}
        </>} />
      {!list.length ? <Empty title="No projects yet" hint="Group related tasks, milestones and files into a project." /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => { const s = stats.get(p.id) ?? { total: 0, done: 0, overdue: 0 }; const pc = s.total ? (s.done / s.total) * 100 : 0; return (
            <Link key={p.id} href={`/projects/view?id=${p.id}`} className="card block hover:border-blue">
              <div className="mb-2 flex items-start gap-2"><span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: p.color }} />
                <div className="min-w-0 flex-1"><div className="truncate font-semibold">{p.name}</div><div className="text-xs text-muted">{p.workspace === 'work' ? `Work · owner ${personName(p.project_owner_id)}` : 'Personal'}</div></div>
                <Badge color={priorityColor[p.priority]}>{PRIORITY_LABEL[p.priority]}</Badge></div>
              <Progress value={pc} />
              <div className="mt-2 flex justify-between text-xs text-muted"><span>{s.done}/{s.total} tasks · {label(p.status)}</span>
                <span className={s.overdue ? 'font-semibold text-coral' : ''}>{s.overdue ? `${s.overdue} overdue · ` : ''}{p.deadline ? `Due ${fmtDate(p.deadline)}` : 'No deadline'}</span></div>
            </Link>); })}
        </div>
      )}
      <ProjectModal open={!!modal} onClose={() => setModal(null)} workspace={modal ?? 'personal'} />
    </div>
  );
}
