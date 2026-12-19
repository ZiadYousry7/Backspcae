'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { subDays } from 'date-fns';
import { Download } from 'lucide-react';
import { NPD_STAGES, groupTasks, isOverdue, npdPipeline, taskMetrics, today, toDateKey, weeklyThroughput, type Project, type Row, type Task } from '@lp/core';
import { useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, fmtDateTime, hours } from '@/lib/format';
import { exportPdf, exportXlsx, table } from '@/lib/reports';
import { BarsChart } from '@/components/charts';
import { Badge, Card, Empty, PageHeader, Progress, Segmented, Spinner, Stat } from '@/components/ui';

export default function WorkPage() {
  const me = useMe();
  const tasks = useRows<Task>('tasks');
  const projects = useRows<Project>('projects');
  const npd = useRows<Row<'npd_projects'>>('npd_projects');
  const plan = useRows<Row<'npd_stage_plan'>>('npd_stage_plan');
  const approvals = useRows<Row<'npd_approval_requests'>>('npd_approval_requests');
  const meetings = useRows<Row<'meetings'>>('meetings');
  const taskDepts = useRows<Row<'task_departments'>>('task_departments');
  const [days, setDays] = useState<'7' | '30' | '90'>('30');
  const t = today();
  const from = toDateKey(subDays(new Date(), Number(days)));
  const org = me.org;
  const data = useMemo(() => {
    if (!tasks || !projects || !npd || !plan || !approvals || !meetings || !taskDepts || !org) return null;
    const wt = tasks.filter((x) => x.workspace === 'work' && x.org_id === org.id && !x.parent_task_id);
    const deptOf = new Map<string, string[]>();
    for (const d of taskDepts) deptOf.set(d.task_id, [...(deptOf.get(d.task_id) ?? []), d.department_id]);
    const projs = projects.filter((p) => p.workspace === 'work' && p.org_id === org.id);
    const np = npd.filter((p) => p.org_id === org.id);
    return {
      wt, projs, np, m: taskMetrics(wt, t, from, t),
      byPerson: groupTasks(wt, (x) => [x.assignee_id ?? 'unassigned'], t),
      byDept: groupTasks(wt, (x) => deptOf.get(x.id) ?? [], t),
      byProject: groupTasks(wt, (x) => [x.project_id], t),
      throughput: weeklyThroughput(wt, from, t).map((w) => ({ ...w, label: fmtDate(w.week, 'd MMM') })),
      pipe: npdPipeline(np, plan, t),
      pending: approvals.filter((a) => a.org_id === org.id && a.status === 'pending'),
      upcoming: meetings.filter((x) => x.org_id === org.id && x.workspace === 'work' && x.status !== 'cancelled' && x.starts_at >= new Date().toISOString()).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 6),
    };
  }, [tasks, projects, npd, plan, approvals, meetings, taskDepts, org, t, from]);
  if (me.loading) return <Spinner />;
  if (!org) return <Empty title="No organization" hint="The executive view summarises your organization's work." />;
  if (!data) return <Spinner />;
  const { m } = data;
  const name = (k: string) => (k === 'unassigned' ? 'Unassigned' : me.personName(k));
  const dept = (k: string) => me.departments.find((d) => d.id === k)?.name ?? '—';
  const proj = (k: string) => data.projs.find((p) => p.id === k)?.name ?? '—';
  const overdueTasks = data.wt.filter((x) => isOverdue(x, t)).sort((a, b) => a.due_date!.localeCompare(b.due_date!));
  const report = () => [
    table('People', data.byPerson, [{ header: 'Person', value: (g) => name(g.key) }, { header: 'Open', value: (g) => g.open }, { header: 'Overdue', value: (g) => g.overdue }, { header: 'Completed', value: (g) => g.completed }, { header: 'Planned hours', value: (g) => Math.round(g.plannedMin / 6) / 10 }]),
    table('Departments', data.byDept, [{ header: 'Department', value: (g) => dept(g.key) }, { header: 'Open', value: (g) => g.open }, { header: 'Overdue', value: (g) => g.overdue }, { header: 'Completed', value: (g) => g.completed }]),
    table('Projects', data.byProject, [{ header: 'Project', value: (g) => proj(g.key) }, { header: 'Open', value: (g) => g.open }, { header: 'Overdue', value: (g) => g.overdue }, { header: 'Completed', value: (g) => g.completed }]),
    table('Overdue tasks', overdueTasks, [{ header: 'Task', value: (x) => x.title }, { header: 'Due', value: (x) => x.due_date }, { header: 'Assignee', value: (x) => name(x.assignee_id ?? 'unassigned') }, { header: 'Priority', value: (x) => x.priority }, { header: 'Status', value: (x) => x.status }]),
    table('NPD pipeline', data.pipe.byStage, [{ header: 'Stage', value: (s) => `${s.stage}. ${NPD_STAGES[s.stage - 1]!.name}` }, { header: 'Active projects', value: (s) => s.count }]),
  ];
  const summary = [`Period: last ${days} days (to ${t})`, `Open ${m.open} · overdue ${m.overdue} · completed ${m.completedInRange} · on-time ${m.onTimeRate ?? '—'}% · completion ${m.completionRate ?? '—'}%`,
    `NPD active ${data.pipe.active} · delayed ${data.pipe.delayedIds.length} · launched ${data.pipe.launched} · pending approvals ${data.pending.length}`];
  return (
    <div>
      <PageHeader title="Executive view" subtitle={`${org.name} — work data you are permitted to see. Personal data is never included.`}
        actions={<><Segmented value={days} onChange={setDays} options={[{ id: '7', label: '7d' }, { id: '30', label: '30d' }, { id: '90', label: '90d' }]} />
          <button className="btn-outline" onClick={() => void exportXlsx(`executive-${t}`, report())}><Download size={14} /> Excel</button>
          <button className="btn-outline" onClick={() => void exportPdf(`executive-${t}`, `${org.name} — Executive report`, report(), summary)}><Download size={14} /> PDF</button></>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="Open tasks" value={m.open} tone="blue" /><Stat label="Overdue" value={m.overdue} tone="coral" /><Stat label="Due in 7 days" value={m.dueThisWeek} tone="yellow" />
        <Stat label={`Completed (${days}d)`} value={m.completedInRange} tone="green" /><Stat label="On-time rate" value={m.onTimeRate === null ? '—' : `${m.onTimeRate}%`} tone="lavender" hint="of completed tasks with a deadline" />
        <Stat label="Avg cycle time" value={m.avgCycleDays === null ? '—' : `${m.avgCycleDays} d`} tone="blue" hint="created → completed" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Throughput (tasks per week)" className="lg:col-span-2"><BarsChart data={data.throughput} x="label" bars={[{ key: 'created', label: 'Created', color: '#8EC5FF' }, { key: 'completed', label: 'Completed', color: '#7FC8A9' }]} /></Card>
        <Card title="NPD pipeline" actions={<Link href="/npd" className="text-xs text-blue">Open</Link>}>
          <div className="mb-2 flex flex-wrap gap-2 text-xs"><Badge>{data.pipe.active} active</Badge><Badge color="#E76F6F">{data.pipe.delayedIds.length} delayed</Badge><Badge color="#7FC8A9">{data.pipe.launched} launched</Badge><Badge>{data.pending.length} approvals pending</Badge></div>
          <ul className="space-y-1">{data.pipe.byStage.map((s) => <li key={s.stage} className="flex items-center gap-2 text-xs"><span className="w-40 truncate">{s.stage}. {NPD_STAGES[s.stage - 1]!.name}</span>
            <Progress value={data.pipe.active ? (s.count / data.pipe.active) * 100 : 0} className="flex-1" color="var(--lavender)" /><b className="w-5 text-right">{s.count}</b></li>)}</ul></Card>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Team workload">{!data.byPerson.length ? <p className="muted">No work tasks.</p> : <table className="w-full text-sm"><thead className="text-left text-xs text-muted"><tr><th>Person</th><th>Open</th><th>Overdue</th><th>Done</th><th>Planned</th></tr></thead>
          <tbody>{data.byPerson.map((g) => <tr key={g.key} className="border-t border-border"><td className="py-1">{name(g.key)}</td><td>{g.open}</td><td className={g.overdue ? 'font-semibold text-coral' : ''}>{g.overdue}</td><td>{g.completed}</td><td>{hours(g.plannedMin)}</td></tr>)}</tbody></table>}</Card>
        <Card title="Departments">{!data.byDept.length ? <p className="muted">No tasks are assigned to departments yet.</p> : <table className="w-full text-sm"><thead className="text-left text-xs text-muted"><tr><th>Department</th><th>Open</th><th>Overdue</th><th>Done</th></tr></thead>
          <tbody>{data.byDept.map((g) => <tr key={g.key} className="border-t border-border"><td className="py-1">{dept(g.key)}</td><td>{g.open}</td><td className={g.overdue ? 'font-semibold text-coral' : ''}>{g.overdue}</td><td>{g.completed}</td></tr>)}</tbody></table>}</Card>
        <Card title="Projects">{!data.projs.length ? <p className="muted">No work projects.</p> : <ul className="space-y-2">{data.projs.filter((p) => p.status !== 'cancelled').map((p) => { const g = data.byProject.find((x) => x.key === p.id); const total = (g?.open ?? 0) + (g?.completed ?? 0); return (
          <li key={p.id}><Link href={`/projects/view?id=${p.id}`} className="block text-sm"><div className="flex justify-between"><span className="font-medium">{p.name}</span><span className="text-xs text-muted">{p.deadline ? `due ${fmtDate(p.deadline)}` : ''}{g?.overdue ? ` · ${g.overdue} overdue` : ''}</span></div>
            <Progress value={total ? ((g?.completed ?? 0) / total) * 100 : 0} className="mt-1" color={g?.overdue ? 'var(--coral)' : 'var(--green)'} /></Link></li>); })}</ul>}</Card>
        <Card title="Needs attention">
          {!overdueTasks.length && !data.pending.length ? <p className="muted">Nothing overdue. 🎉</p> : <ul className="space-y-1 text-sm">
            {overdueTasks.slice(0, 8).map((x) => <li key={x.id}><Link href={`/tasks?ws=work&open=${x.id}`} className="flex justify-between gap-2"><span className="truncate">{x.title}</span><span className="whitespace-nowrap text-xs text-coral">{fmtDate(x.due_date, 'd MMM')} · {name(x.assignee_id ?? 'unassigned')}</span></Link></li>)}
            {data.pending.filter((a) => a.due_at && a.due_at < new Date().toISOString()).slice(0, 5).map((a) => <li key={a.id}><Link href="/npd/approvals" className="flex justify-between gap-2"><span className="truncate">Approval: {a.title}</span><span className="text-xs text-coral">due {fmtDateTime(a.due_at)}</span></Link></li>)}</ul>}
          {data.upcoming.length > 0 && <><div className="mt-3 text-xs font-semibold text-muted">Upcoming meetings</div><ul className="mt-1 space-y-1 text-sm">{data.upcoming.map((x) => <li key={x.id}><Link href={`/meetings?open=${x.id}`} className="flex justify-between"><span className="truncate">{x.title}</span><span className="text-xs text-muted">{fmtDateTime(x.starts_at)}</span></Link></li>)}</ul></>}
        </Card>
      </div>
    </div>
  );
}
