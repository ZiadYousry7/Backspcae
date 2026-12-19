'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { CURRENCIES, NPD_STAGES, QUANTITY_UNITS, forecastSchema, forecastVariance, npdStageName, today, type NpdForecast, type Task } from '@lp/core';
import { useMutate } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, fmtDateTime, label, money } from '@/lib/format';
import { EntityForm, opts, type FieldSpec } from '../form';
import { NewMeetingModal } from '../meetings';
import { NewTaskModal, TaskCard, TaskDetail } from '../tasks';
import { Badge, Card, Empty, Modal, cx } from '../ui';
import { APPROVAL_COLOR, type NpdData, type Risk } from './data';
import { ApprovalList, RequestApprovalButton, useRequestApproval } from './approvals';

export function DepartmentsTab({ d }: { d: NpdData }) {
  const { create, update, remove } = useMutate();
  const me = useMe();
  const [dept, setDept] = useState(''); const [m, setM] = useState({ user: '', role: 'contributor' });
  const editable = d.access.govern;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Participating departments">
        <div className="space-y-2">
          {d.departments.map((pd) => { const dp = me.departments.find((x) => x.id === pd.department_id); return (
            <div key={pd.id} className="rounded-xl border border-border p-2 text-sm">
              <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: dp?.color }} /><b className="flex-1">{dp?.name ?? 'Department'}</b>
                {editable && <input type="date" className="input w-36 py-1" value={pd.due_date ?? ''} onChange={(e) => void update('npd_project_departments', pd.id, { due_date: e.target.value || null })} aria-label="Due" />}
                {editable && <button className="text-xs text-coral" onClick={() => void remove('npd_project_departments', pd.id)}>Remove</button>}</div>
              <textarea className="input mt-2" rows={2} placeholder="Responsibilities" disabled={!editable} defaultValue={pd.responsibilities ?? ''} onBlur={(e) => e.target.value !== (pd.responsibilities ?? '') && void update('npd_project_departments', pd.id, { responsibilities: e.target.value || null })} />
            </div>); })}
          {!d.departments.length && <p className="muted">No departments yet. Stage 3 requires at least one.</p>}
          {editable && <div className="flex gap-2"><select className="input" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department"><option value="">Add department…</option>
            {me.departments.filter((x) => x.is_active && !d.departments.some((p) => p.department_id === x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <button className="btn-outline" disabled={!dept} onClick={() => { void create('npd_project_departments', { project_id: d.project.id, department_id: dept }); setDept(''); }}>Add</button></div>}
        </div>
      </Card>
      <Card title="Project team">
        <div className="space-y-2 text-sm">
          {d.members.map((x) => (
            <div key={x.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-2">
              <span className="flex-1 font-medium">{me.personName(x.user_id)}</span>
              <select className="input w-32 py-1" value={x.role} disabled={!editable} onChange={(e) => void update('npd_project_members', x.id, { role: e.target.value })} aria-label="Role">{['lead', 'contributor', 'reviewer', 'viewer'].map((r) => <option key={r} value={r}>{label(r)}</option>)}</select>
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={x.notify} disabled={!editable} onChange={() => void update('npd_project_members', x.id, { notify: !x.notify })} /> CC</label>
              {editable && <button className="text-xs text-coral" onClick={() => void remove('npd_project_members', x.id)}>Remove</button>}
            </div>))}
          {!d.members.length && <p className="muted">Owner, direct manager, CC users and Marketing receive project communications by default.</p>}
          {editable && <div className="flex gap-2"><select className="input" value={m.user} onChange={(e) => setM({ ...m, user: e.target.value })} aria-label="Member"><option value="">Add person…</option>
            {me.orgMembers.filter((o) => !d.members.some((x) => x.user_id === o.user_id)).map((o) => <option key={o.user_id} value={o.user_id}>{me.personName(o.user_id)}</option>)}</select>
            <select className="input w-32" value={m.role} onChange={(e) => setM({ ...m, role: e.target.value })} aria-label="New member role">{['lead', 'contributor', 'reviewer', 'viewer'].map((r) => <option key={r} value={r}>{label(r)}</option>)}</select>
            <button className="btn-outline" disabled={!m.user} onClick={() => { const om = me.orgMembers.find((o) => o.user_id === m.user); void create('npd_project_members', { project_id: d.project.id, user_id: m.user, role: m.role, notify: true, department_id: om?.department_id ?? null }); setM({ ...m, user: '' }); }}>Add</button></div>}
        </div>
      </Card>
    </div>
  );
}

export function NpdTasksTab({ d }: { d: NpdData }) {
  const [add, setAdd] = useState(false); const [openId, setOpenId] = useState<string | null>(null);
  const { update } = useMutate();
  const byStage = NPD_STAGES.map((s) => ({ s, tasks: d.tasks.filter((t) => (t.npd_stage ?? 1) === s.stage) })).filter((x) => x.tasks.length || x.s.stage === d.project.stage);
  const checklists = d.checklist.filter((c) => c.stage === d.project.stage);
  const open = d.tasks.find((t) => t.id === openId) ?? null;
  return (
    <div className="space-y-4">
      <div className="flex justify-end">{d.access.write && <button className="btn-primary" onClick={() => setAdd(true)}><Plus size={14} /> Task for this stage</button>}</div>
      {checklists.length > 0 && <Card title={`Stage ${d.project.stage} checklist`}>
        <div className="space-y-1">{checklists.map((c) => <label key={c.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.is_done} disabled={!d.access.write} onChange={() => void update('npd_checklist_items', c.id, { is_done: !c.is_done, done_at: c.is_done ? null : new Date().toISOString() })} />
          <span className={cx(c.is_done && 'line-through text-muted')}>{c.label}</span>{c.due_date && <span className="ml-auto text-xs text-muted">{fmtDate(c.due_date)}</span>}</label>)}</div></Card>}
      {byStage.map(({ s, tasks }) => <Card key={s.stage} title={`${s.stage}. ${s.name}`}>{tasks.length ? <div className="space-y-2">{tasks.map((t: Task) => <TaskCard key={t.id} t={t} onOpen={(x) => setOpenId(x.id)} />)}</div> : <p className="muted">No tasks for this stage yet. Stage templates create tasks automatically when the project enters a stage.</p>}</Card>)}
      <NewTaskModal open={add} onClose={() => setAdd(false)} workspace="work" defaults={{ npd_project_id: d.project.id, npd_stage: d.project.stage, title: '' }} />
      <TaskDetail task={open} onClose={() => setOpenId(null)} onOpen={(t) => setOpenId(t.id)} />
    </div>
  );
}

export function ApprovalsTab({ d }: { d: NpdData }) {
  const me = useMe();
  const request = useRequestApproval();
  const p = d.project;
  const people = me.orgMembers.map((m) => ({ value: m.user_id, label: me.personName(m.user_id) }));
  const gateReqs = d.stageReqs.filter((r) => r.kind === 'approval');
  return (
    <div className="space-y-4">
      <Card title={`Stage ${p.stage} gate requirements`}>
        {!d.stageReqs.length ? <p className="muted">No configured requirements for this stage (built-in gate rules still apply).</p> : (
          <div className="space-y-2">{d.stageReqs.map((r) => { const ok = d.satisfied(r); const open = d.approvals.some((a) => a.requirement_id === r.id && a.status === 'pending'); return (
            <div key={r.id} className="flex flex-wrap items-center gap-2 text-sm">
              <Badge color={ok ? '#7FC8A9' : '#F6D365'}>{ok ? 'Satisfied' : r.is_mandatory ? 'Required' : 'Optional'}</Badge>
              <span className="flex-1">{label(r.kind)}: {r.label}{r.department_id && <span className="text-muted"> · {me.departments.find((x) => x.id === r.department_id)?.name}</span>}</span>
              {r.kind === 'document' && !ok && <span className="text-xs text-muted">Upload under Documents with category “{r.code}”</span>}
              {r.kind === 'approval' && !ok && !open && d.access.write && <RequestApprovalButton departments={me.departments} people={people} defaultDept={r.department_id}
                onRequest={(o) => request({ project_id: p.id, org_id: p.org_id, stage: p.stage, subject_type: 'stage_gate', requirement_id: r.id, title: r.label, ...o, department_id: o.department_id ?? r.department_id })} />}
              {open && <span className="chip bg-yellow-soft">Awaiting decision</span>}
            </div>); })}</div>)}
        {!gateReqs.length && d.access.write && <div className="mt-3"><RequestApprovalButton label="Request ad-hoc stage approval" departments={me.departments} people={people}
          onRequest={(o) => request({ project_id: p.id, org_id: p.org_id, stage: p.stage, subject_type: 'stage_gate', title: `Stage ${p.stage} approval — ${npdStageName(p.stage)}`, ...o })} /></div>}
      </Card>
      <Card title="Approval history (immutable)"><ApprovalList requests={d.approvals} decisions={d.decisions} /></Card>
    </div>
  );
}

const riskFields: FieldSpec[] = [
  { name: 'title', label: 'Risk', type: 'text', required: true, span: 2 },
  { name: 'description', label: 'Description', type: 'textarea', rows: 2 },
  { name: 'probability', label: 'Probability (1–5)', type: 'int', min: 1, max: 5, required: true },
  { name: 'impact', label: 'Impact (1–5)', type: 'int', min: 1, max: 5, required: true },
  { name: 'status', label: 'Status', type: 'select', required: true, options: opts(['open', 'mitigating', 'closed']) },
  { name: 'risk_owner_id', label: 'Risk owner', type: 'select' },
  { name: 'mitigation', label: 'Mitigation plan', type: 'textarea', rows: 2 },
];
export function RisksTab({ d }: { d: NpdData }) {
  const { create, update } = useMutate();
  const me = useMe();
  const [edit, setEdit] = useState<Risk | 'new' | null>(null);
  const fields = riskFields.map((f) => f.name === 'risk_owner_id' ? { ...f, options: me.orgMembers.map((m) => ({ value: m.user_id, label: me.personName(m.user_id) })) } : f);
  const sorted = [...d.risks].sort((a, b) => b.probability * b.impact - a.probability * a.impact);
  const tone = (s: number) => (s >= 15 ? '#E76F6F' : s >= 8 ? '#F4A261' : '#7FC8A9');
  return (
    <div className="space-y-3">
      <div className="flex justify-end">{d.access.write && <button className="btn-primary" onClick={() => setEdit('new')}><Plus size={14} /> Risk</button>}</div>
      {!sorted.length ? <Empty title="No risks registered" /> : <div className="grid gap-2 md:grid-cols-2">{sorted.map((r) => { const s = r.probability * r.impact; return (
        <button key={r.id} className="card text-left hover:border-blue" onClick={() => d.access.write && setEdit(r)}>
          <div className="flex items-center gap-2"><Badge color={tone(s)}>Score {s}</Badge><b className="flex-1">{r.title}</b><span className="text-xs text-muted">{label(r.status)}</span></div>
          <div className="mt-1 text-xs text-muted">P{r.probability} × I{r.impact} · Owner {me.personName(r.risk_owner_id)}</div>
          {r.mitigation && <p className="mt-1 text-sm">{r.mitigation}</p>}
        </button>); })}</div>}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'New risk' : 'Edit risk'}>
        {edit && <EntityForm fields={fields} initial={edit === 'new' ? { probability: 3, impact: 3, status: 'open' } : edit} onCancel={() => setEdit(null)}
          onSubmit={async (v) => { if (edit === 'new') await create('npd_risks', { ...v, project_id: d.project.id }); else await update('npd_risks', edit.id, v); setEdit(null); }} />}
      </Modal>
    </div>
  );
}

export function NpdMeetingsTab({ d }: { d: NpdData }) {
  const me = useMe();
  const [open, setOpen] = useState<'rnd' | 'one' | null>(null);
  const per = me.org?.rnd_meetings_per_week ?? 2;
  const days = per >= 2 ? [0, 3] : [0]; // Sunday & Wednesday by default
  const mkt = me.orgMembers.filter((m) => me.departments.find((x) => x.id === m.department_id)?.code === 'MKT').map((m) => m.user_id);
  const cc = [...new Set([d.project.direct_manager_id, d.project.project_owner_id, ...mkt].filter(Boolean) as string[])];
  const start = new Date(); start.setDate(start.getDate() + 1); start.setHours(10, 0, 0, 0);
  const list = [...d.meetings].sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-end gap-2">
        <button className="btn-outline" onClick={() => setOpen('one')}><Plus size={14} /> Meeting</button>
        <button className="btn-primary" onClick={() => setOpen('rnd')}>Schedule R&amp;D meetings ({per}/week)</button>
      </div>
      {!list.length ? <Empty title="No meetings linked" hint={`R&D meetings default to ${per} per week, with Marketing and the direct manager included.`} /> : (
        <Card><div className="space-y-1">{list.map((m) => <a key={m.id} href={`/meetings?open=${m.id}`} className="flex gap-3 rounded-lg p-1.5 text-sm hover:bg-surface-2"><span className="w-40 text-muted">{fmtDateTime(m.starts_at)}</span><span className="flex-1 font-medium">{m.title}</span><span className="text-xs text-muted">{label(m.status)}</span></a>)}</div></Card>)}
      <NewMeetingModal open={!!open} onClose={() => setOpen(null)} workspace="work" participants={cc}
        defaults={{ title: open === 'rnd' ? `R&D meeting — ${d.project.name}` : `${d.project.name} meeting`, npd_project_id: d.project.id, starts_at: start.toISOString(),
          ends_at: new Date(start.getTime() + 3600_000).toISOString(), repeat_days: open === 'rnd' ? days : [], repeat_weeks: 8 }} />
    </div>
  );
}

const forecastFields: FieldSpec[] = [
  { name: 'period_start', label: 'Period start', type: 'date', required: true }, { name: 'period_end', label: 'Period end', type: 'date', required: true },
  { name: 'channel', label: 'Channel', type: 'text', required: true, placeholder: 'e.g. Retail, Q-commerce, Export' },
  { name: 'quantity', label: 'Forecast quantity', type: 'number', min: 0, required: true },
  { name: 'unit', label: 'Unit', type: 'select', required: true, options: opts(QUANTITY_UNITS) },
  { name: 'currency', label: 'Currency', type: 'select', required: true, options: opts(CURRENCIES) },
  { name: 'expected_revenue_minor', label: 'Expected revenue', type: 'money', currencyField: 'currency' },
];
export function LaunchTab({ d }: { d: NpdData }) {
  const { create, update } = useMutate();
  const me = useMe();
  const request = useRequestApproval();
  const p = d.project;
  const [edit, setEdit] = useState<NpdForecast | 'new' | null>(null);
  const [actual, setActual] = useState<NpdForecast | null>(null);
  const launchItems = d.checklist.filter((c) => c.stage >= 8);
  return (
    <div className="space-y-4">
      <Card title="Launch readiness"><dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="label">Final product name</dt><dd>{p.final_product_name ?? '—'}</dd></div><div><dt className="label">Product code / barcode</dt><dd>{p.product_code ?? '—'} / {p.barcode ?? '—'}</dd></div>
        <div><dt className="label">Official launch date</dt><dd>{fmtDate(p.launch_date)}</dd></div><div><dt className="label">Target launch date</dt><dd>{fmtDate(p.target_launch_date)}</dd></div></dl>
        <p className="mt-2 text-xs text-muted">Edit these in Overview → Controlled fields.</p></Card>
      {launchItems.length > 0 && <Card title="Launch checklists">{launchItems.map((c) => <label key={c.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.is_done} disabled={!d.access.write} onChange={() => void update('npd_checklist_items', c.id, { is_done: !c.is_done, done_at: c.is_done ? null : new Date().toISOString() })} />
        <span className={cx(c.is_done && 'line-through text-muted')}>Stage {c.stage}: {c.label}</span></label>)}</Card>}
      <Card title="Sales forecasts" actions={d.access.write && <button className="btn-outline text-xs" onClick={() => setEdit('new')}><Plus size={12} /> Forecast</button>}>
        <p className="mb-2 text-xs text-muted">Only approved forecasts feed warehouse and procurement planning. Approved forecasts are locked except for actuals.</p>
        {!d.forecasts.length ? <p className="muted">No forecasts yet.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-muted"><tr><th>Period</th><th>Channel</th><th>Forecast</th><th>Actual</th><th>Variance</th><th>Status</th><th /></tr></thead>
          <tbody>{d.forecasts.map((f) => { const v = forecastVariance(f); return (
            <tr key={f.id} className="border-t border-border"><td className="py-1.5">{fmtDate(f.period_start, 'd MMM')} – {fmtDate(f.period_end, 'd MMM yy')}</td><td>{f.channel}</td><td>{f.quantity} {f.unit}</td>
              <td>{f.actual_quantity ?? '—'}</td><td className={v && v.diff < 0 ? 'text-coral' : 'text-green'}>{v ? `${v.diff > 0 ? '+' : ''}${v.diff} (${v.pct ?? '—'}%)` : '—'}</td>
              <td><Badge color={APPROVAL_COLOR[f.status]}>{label(f.status)}</Badge></td>
              <td className="text-right">{d.access.write && ['draft', 'rejected', 'changes_requested'].includes(f.status) && <button className="btn-ghost text-xs" onClick={() => setEdit(f)}>Edit</button>}
                {d.access.write && f.status === 'draft' && f.version > 0 && <RequestApprovalButton label="Submit" departments={me.departments} defaultDept={me.departments.find((x) => x.code === 'SAL')?.id}
                  people={me.orgMembers.map((m) => ({ value: m.user_id, label: me.personName(m.user_id) }))}
                  onRequest={async (o) => { await update('npd_forecasts', f.id, { status: 'submitted' }); await request({ project_id: p.id, org_id: p.org_id, stage: p.stage, subject_type: 'forecast', subject_id: f.id, title: `Forecast ${f.channel} ${f.period_start}`, ...o }); }} />}
                {f.status === 'approved' && d.access.write && <button className="btn-ghost text-xs" onClick={() => setActual(f)}>Record actuals</button>}</td></tr>); })}</tbody></table></div>}
      </Card>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'New forecast' : 'Edit forecast'}>
        {edit && <EntityForm fields={forecastFields} schema={forecastSchema} onCancel={() => setEdit(null)}
          initial={edit === 'new' ? { project_id: p.id, unit: 'carton', currency: p.currency, period_start: today() } : edit}
          onSubmit={async (v) => { const values = { ...v, project_id: p.id, status: 'draft' }; if (edit === 'new') await create('npd_forecasts', values); else await update('npd_forecasts', edit.id, values); setEdit(null); }} />}
      </Modal>
      <Modal open={!!actual} onClose={() => setActual(null)} title="Record actuals">
        {actual && <EntityForm fields={[{ name: 'actual_quantity', label: `Actual quantity (${actual.unit})`, type: 'number', min: 0, required: true }, { name: 'actual_revenue_minor', label: 'Actual revenue', type: 'money', currency: actual.currency }]}
          initial={actual} onCancel={() => setActual(null)} onSubmit={async (v) => { await update('npd_forecasts', actual.id, { actual_quantity: v.actual_quantity, actual_revenue_minor: v.actual_revenue_minor }); setActual(null); }} />}
      </Modal>
    </div>
  );
}

const perfFields: FieldSpec[] = [
  { name: 'period_start', label: 'Period start', type: 'date', required: true }, { name: 'period_end', label: 'Period end', type: 'date', required: true },
  { name: 'sales_qty', label: 'Units sold', type: 'number', min: 0, required: true }, { name: 'unit', label: 'Unit', type: 'select', required: true, options: opts(QUANTITY_UNITS) },
  { name: 'currency', label: 'Currency', type: 'select', required: true, options: opts(CURRENCIES) },
  { name: 'revenue_minor', label: 'Revenue', type: 'money', currencyField: 'currency', required: true }, { name: 'cogs_minor', label: 'Cost of goods sold', type: 'money', currencyField: 'currency' },
  { name: 'returns_qty', label: 'Returns', type: 'number', min: 0 }, { name: 'complaints', label: 'Customer complaints', type: 'int', min: 0 },
  { name: 'market_acceptance', label: 'Market acceptance (1–5)', type: 'int', min: 1, max: 5 },
  { name: 'customer_feedback', label: 'Customer feedback', type: 'textarea', rows: 2 }, { name: 'production_issues', label: 'Production issues', type: 'textarea', rows: 2 },
];
export function PerformanceTab({ d }: { d: NpdData }) {
  const { create } = useMutate();
  const [add, setAdd] = useState(false);
  const p = d.project;
  return (
    <div className="space-y-3">
      <div className="flex justify-end">{d.access.write && <button className="btn-primary" onClick={() => setAdd(true)}><Plus size={14} /> Period</button>}</div>
      {!d.performance.length ? <Empty title="No post-launch data yet" hint="Record sales, margin, returns, complaints and feedback for each period after launch." /> : (
        <div className="card overflow-x-auto p-0"><table className="w-full min-w-[760px] text-sm">
          <thead className="bg-surface-2 text-left text-xs text-muted"><tr>{['Period', 'Sold', 'Revenue', 'Gross margin', 'Returns', 'Complaints', 'Acceptance'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{d.performance.map((r) => { const gm = r.cogs_minor != null && r.revenue_minor ? Math.round(((r.revenue_minor - r.cogs_minor) / r.revenue_minor) * 1000) / 10 : null; return (
            <tr key={r.id} className="border-t border-border"><td className="px-3 py-2">{fmtDate(r.period_start, 'd MMM')} – {fmtDate(r.period_end, 'd MMM yy')}</td><td className="px-3 py-2">{r.sales_qty} {r.unit}</td>
              <td className="px-3 py-2">{money(r.revenue_minor, r.currency)}</td><td className="px-3 py-2">{gm === null ? '—' : `${gm}%`}</td><td className="px-3 py-2">{r.returns_qty}</td><td className="px-3 py-2">{r.complaints}</td><td className="px-3 py-2">{r.market_acceptance ?? '—'}/5</td></tr>); })}</tbody></table></div>)}
      <Modal open={add} onClose={() => setAdd(false)} title="Post-launch performance" wide>
        <EntityForm fields={perfFields} initial={{ unit: 'carton', currency: p.currency, returns_qty: 0, complaints: 0 }} onCancel={() => setAdd(false)}
          extraValidate={(v) => (v.period_end && v.period_start && String(v.period_end) < String(v.period_start) ? { period_end: 'Must be after start' } : ({} as Record<string, string>))}
          onSubmit={async (v) => { await create('npd_performance', { ...v, project_id: p.id }); setAdd(false); }} />
      </Modal>
    </div>
  );
}
