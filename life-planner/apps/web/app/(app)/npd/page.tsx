'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { NPD_STAGES, npdStageName, today, type NpdApprovalRequest, type NpdProject } from '@lp/core';
import { useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, label, money } from '@/lib/format';
import { exportCsv, exportXlsx, table } from '@/lib/reports';
import { IMPORTANCE_COLOR, type StagePlan } from '@/components/npd/data';
import { Badge, Empty, PageHeader, Segmented, Spinner, Stat } from '@/components/ui';

export default function NpdPipeline() {
  const projects = useRows<NpdProject>('npd_projects');
  const approvals = useRows<NpdApprovalRequest>('npd_approval_requests');
  const plan = useRows<StagePlan>('npd_stage_plan');
  const { org, personName } = useMe();
  const [view, setView] = useState<'board' | 'list'>('board');
  const [status, setStatus] = useState('active');
  const [q, setQ] = useState('');
  const list = useMemo(() => (projects ?? []).filter((p) => p.org_id === org?.id && (!status || p.status === status)
    && (!q || `${p.name} ${p.project_code ?? ''} ${p.category ?? ''} ${p.final_product_name ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [projects, org, status, q]);
  if (!projects) return <Spinner />;
  const delayed = new Set((plan ?? []).filter((x) => x.planned_end && !x.actual_end && x.actual_start && x.planned_end < today()).map((x) => x.project_id));
  const pending = (approvals ?? []).filter((a) => a.status === 'pending');
  const rows = table('NPD pipeline', list, [
    { header: 'Code', value: (p) => p.project_code }, { header: 'Name', value: (p) => p.final_product_name || p.name }, { header: 'Stage', value: (p) => `${p.stage}. ${npdStageName(p.stage)}` },
    { header: 'Status', value: (p) => label(p.status) }, { header: 'Importance', value: (p) => label(p.strategic_importance) }, { header: 'Owner', value: (p) => personName(p.project_owner_id) },
    { header: 'Target launch', value: (p) => p.target_launch_date }, { header: 'Launch', value: (p) => p.launch_date }, { header: 'Delayed', value: (p) => (delayed.has(p.id) ? 'Yes' : 'No') },
  ]);
  return (
    <div>
      <PageHeader title="NPD Pipeline" subtitle="10 fixed stages from idea to post-launch evaluation. Gates are enforced by the server."
        actions={<><Segmented value={view} onChange={setView} options={[{ id: 'board', label: 'Board' }, { id: 'list', label: 'List' }]} />
          <select className="input w-36" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">All statuses</option>{['active', 'on_hold', 'launched', 'completed', 'cancelled'].map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
          <input className="input w-44" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search projects" />
          <button className="btn-outline" onClick={() => exportCsv('npd-pipeline', rows)}>CSV</button><button className="btn-outline" onClick={() => void exportXlsx('npd-pipeline', [rows])}>Excel</button>
          <Link href="/npd/idea" className="btn-primary"><Plus size={14} /> Submit idea</Link></>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active projects" value={(projects ?? []).filter((p) => p.org_id === org?.id && p.status === 'active').length} tone="blue" />
        <Stat label="Ideas (Stage 1–2)" value={list.filter((p) => p.stage <= 2).length} tone="yellow" />
        <Stat label="Delayed stages" value={delayed.size} tone={delayed.size ? 'coral' : 'green'} />
        <Stat label="Pending approvals" value={pending.length} tone="lavender" />
      </div>
      {!list.length ? <Empty title="No NPD projects" hint="Submit the first product idea to start the pipeline." /> : view === 'board' ? (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {NPD_STAGES.map((s) => { const items = list.filter((p) => p.stage === s.stage); return (
            <div key={s.stage} className="flex w-64 shrink-0 flex-col gap-2 rounded-2xl bg-surface-2 p-2">
              <div className="px-1 text-xs font-semibold">{s.stage}. {s.name} <span className="float-right text-muted">{items.length}</span></div>
              {items.map((p) => (
                <Link key={p.id} href={`/npd/project?id=${p.id}`} className="rounded-xl border border-border bg-surface p-2.5 text-sm hover:border-blue">
                  <div className="font-medium">{p.final_product_name || p.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1 text-xs text-muted">{p.project_code && <span>{p.project_code}</span>}<Badge color={IMPORTANCE_COLOR[p.strategic_importance]}>{label(p.strategic_importance)}</Badge>
                    {delayed.has(p.id) && <span className="chip bg-coral-soft">Delayed</span>}{p.version === 0 && <span className="chip bg-yellow-soft">Pending sync</span>}</div>
                  <div className="mt-1 text-xs text-muted">{personName(p.project_owner_id ?? p.owner_id)}{p.target_launch_date ? ` · target ${fmtDate(p.target_launch_date, 'MMM yy')}` : ''}</div>
                </Link>))}
            </div>); })}
        </div>
      ) : (
        <div className="card overflow-x-auto p-0"><table className="w-full min-w-[860px] text-sm">
          <thead className="bg-surface-2 text-left text-xs text-muted"><tr>{['Code', 'Product', 'Stage', 'Status', 'Owner', 'Expected price', 'Target launch'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{list.map((p) => <tr key={p.id} className="border-t border-border hover:bg-surface-2"><td className="px-3 py-2">{p.project_code ?? '—'}</td>
            <td className="px-3 py-2"><Link className="font-medium text-blue" href={`/npd/project?id=${p.id}`}>{p.final_product_name || p.name}</Link></td>
            <td className="px-3 py-2">{p.stage}. {npdStageName(p.stage)}{delayed.has(p.id) && <span className="chip ml-1 bg-coral-soft">Delayed</span>}</td><td className="px-3 py-2">{label(p.status)}</td>
            <td className="px-3 py-2">{personName(p.project_owner_id)}</td><td className="px-3 py-2">{money(p.expected_price_minor, p.currency)}</td><td className="px-3 py-2">{fmtDate(p.target_launch_date)}</td></tr>)}</tbody></table></div>
      )}
    </div>
  );
}
