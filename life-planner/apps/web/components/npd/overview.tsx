'use client';
import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock } from 'lucide-react';
import { CURRENCIES, NPD_STAGES, ideaMargin, isAdmin, npdIdeaSchema, npdStageName, stageDurations } from '@lp/core';
import { useMutate } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, fmtDateTime, label, money } from '@/lib/format';
import { toast } from '@/lib/toast';
import { EntityForm, opts, type FieldSpec } from '../form';
import { Badge, Card, Confirm, Modal, Progress, Stat, cx } from '../ui';
import { IMPORTANCE_COLOR, type NpdData } from './data';

export function StageStepper({ stage, plan }: { stage: number; plan: NpdData['plan'] }) {
  return (
    <ol className="flex gap-1 overflow-x-auto pb-1" aria-label="NPD stages">
      {NPD_STAGES.map((s) => {
        const p = plan.find((x) => x.stage === s.stage);
        const state = s.stage < stage ? 'done' : s.stage === stage ? 'current' : 'next';
        return (
          <li key={s.stage} className={cx('min-w-28 flex-1 rounded-xl border px-2 py-1.5 text-xs', state === 'done' ? 'border-green bg-green-soft' : state === 'current' ? 'border-blue bg-blue-soft font-semibold' : 'border-border text-muted')}
            aria-current={state === 'current' ? 'step' : undefined}>
            <div>{s.stage}. {s.name}</div>
            {p?.planned_end && <div className="text-[10px] text-muted">Plan: {fmtDate(p.planned_end, 'd MMM')}</div>}
          </li>
        );
      })}
    </ol>
  );
}

export const IDEA_FIELDS: FieldSpec[] = [
  { name: 'name', label: 'Product idea name', type: 'text', required: true, span: 2 },
  { name: 'category', label: 'Product category', type: 'text', required: true },
  { name: 'strategic_importance', label: 'Strategic importance', type: 'select', required: true, options: opts(['low', 'medium', 'high', 'critical']) },
  { name: 'description', label: 'Product description', type: 'textarea', required: true },
  { name: 'business_opportunity', label: 'Business opportunity', type: 'textarea', rows: 2 },
  { name: 'customer_problem', label: 'Customer problem solved', type: 'textarea', rows: 2 },
  { name: 'target_customer', label: 'Target customer', type: 'text' },
  { name: 'target_market', label: 'Target market', type: 'text' },
  { name: 'competitor_products', label: 'Competitor products', type: 'textarea', rows: 2 },
  { name: 'currency', label: 'Currency', type: 'select', required: true, options: opts(CURRENCIES) },
  { name: 'expected_price_minor', label: 'Expected selling price (per unit)', type: 'money', currencyField: 'currency' },
  { name: 'est_cost_minor', label: 'Estimated cost (per unit)', type: 'money', currencyField: 'currency' },
  { name: 'expected_volume', label: 'Expected sales volume', type: 'number', min: 0 },
  { name: 'volume_unit', label: 'Volume unit', type: 'text', placeholder: 'e.g. cartons / month' },
  { name: 'target_launch_date', label: 'Target launch date', type: 'date' },
];

function ControlledFields({ d }: { d: NpdData }) {
  const { update } = useMutate();
  const me = useMe();
  const p = d.project;
  const people = me.orgMembers.map((m) => ({ value: m.user_id, label: me.personName(m.user_id) }));
  const [open, setOpen] = useState(false);
  const fields: FieldSpec[] = [
    { name: 'project_code', label: 'Official project code', type: 'text' },
    { name: 'project_owner_id', label: 'Project owner', type: 'select', options: people },
    { name: 'direct_manager_id', label: 'Direct manager', type: 'select', options: people },
    { name: 'first_presentation_date', label: 'First formal presentation date', type: 'date' },
    { name: 'official_start_date', label: 'Official start date', type: 'date', hint: me.org?.npd_start_rule === 'manual' ? 'Set manually (organization rule)' : `Set automatically on entering Stage 4 (${label(me.org?.npd_start_rule)}) if empty` },
    { name: 'final_product_name', label: 'Final product name', type: 'text' },
    { name: 'product_code', label: 'Product code', type: 'text' },
    { name: 'barcode', label: 'Barcode', type: 'text' },
    { name: 'launch_date', label: 'Official launch date', type: 'date' },
    { name: 'cc_user_ids', label: 'CC on project communications', type: 'multiselect', options: people },
  ];
  const rows: [string, string][] = [
    ['Project code', p.project_code ?? '—'], ['Project owner', me.personName(p.project_owner_id)], ['Direct manager', me.personName(p.direct_manager_id)],
    ['First presentation', fmtDate(p.first_presentation_date)], ['Official start', fmtDate(p.official_start_date)], ['Final name', p.final_product_name ?? '—'],
    ['Product code', p.product_code ?? '—'], ['Barcode', p.barcode ?? '—'], ['Launch date', fmtDate(p.launch_date)],
    ['CC', p.cc_user_ids.length ? p.cc_user_ids.map(me.personName).join(', ') : 'Marketing (default)'],
  ];
  return (
    <Card title={<span className="inline-flex items-center gap-1"><Lock size={13} /> Controlled fields</span>} actions={d.access.editControlled && <button className="btn-outline text-xs" onClick={() => setOpen(true)}>Edit</button>}>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-2"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
      <Modal open={open} onClose={() => setOpen(false)} title="Controlled fields" wide>
        <EntityForm fields={fields} initial={p} onCancel={() => setOpen(false)}
          onSubmit={async (v) => { await update('npd_projects', p.id, v); setOpen(false); }} />
      </Modal>
    </Card>
  );
}

function StageControls({ d }: { d: NpdData }) {
  const { update } = useMutate();
  const { role } = useMe();
  const p = d.project;
  const [back, setBack] = useState(false);
  const [target, setTarget] = useState(4);
  const canMove = d.access.moveStage && p.status === 'active';
  const pendingSync = p.version === 0 || false;
  return (
    <Card title={`Stage ${p.stage}: ${npdStageName(p.stage)}`}>
      {p.status !== 'active' && <p className="mb-2 rounded-xl bg-yellow-soft p-2 text-sm">Project is <b>{label(p.status)}</b>. Reactivate it to change stages.</p>}
      {d.blockers.length ? (
        <div className="space-y-1">
          <div className="text-sm font-medium">To move to Stage {Math.min(10, p.stage + 1)} ({npdStageName(Math.min(10, p.stage + 1))}):</div>
          {d.blockers.map((b) => <div key={b} className="flex items-start gap-2 text-sm"><AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber" />{b}</div>)}
        </div>
      ) : <div className="flex items-center gap-2 text-sm"><CheckCircle2 size={16} className="text-green" /> All gate criteria met.</div>}
      <div className="mt-3 flex flex-wrap gap-2">
        {p.stage < 10 && <button className="btn-primary" disabled={!canMove || d.blockers.length > 0 || pendingSync} title={!d.access.moveStage ? 'Only the project owner or management can move stages' : ''}
          onClick={async () => { await update('npd_projects', p.id, { stage: p.stage + 1 }); toast.info('Stage change queued — the server re-validates the gate when it syncs.'); }}>
          Advance to Stage {p.stage + 1}</button>}
        {isAdmin(role) && p.stage >= 5 && p.status === 'active' && <button className="btn-outline" onClick={() => setBack(true)}>Send back for rework</button>}
        {d.access.govern && p.status === 'active' && <button className="btn-ghost" onClick={() => void update('npd_projects', p.id, { status: 'on_hold' })}>Put on hold</button>}
        {d.access.govern && p.status === 'on_hold' && <button className="btn-outline" onClick={() => void update('npd_projects', p.id, { status: 'active' })}>Reactivate</button>}
        {d.access.govern && !['cancelled', 'launched', 'completed'].includes(p.status) && <Confirm label="Cancel project" className="btn-ghost text-coral" message="Cancel this NPD project? History and approvals are preserved." onConfirm={() => update('npd_projects', p.id, { status: 'cancelled' }).then(() => undefined)} />}
        {d.access.govern && p.status === 'launched' && p.stage === 10 && <button className="btn-outline" onClick={() => void update('npd_projects', p.id, { status: 'completed' })}>Close project</button>}
      </div>
      <Modal open={back} onClose={() => setBack(false)} title="Send back for rework"
        footer={<><button className="btn-outline" onClick={() => setBack(false)}>Cancel</button><button className="btn-primary" onClick={async () => { await update('npd_projects', p.id, { stage: target }); setBack(false); }}>Send back</button></>}>
        <p className="mb-2 text-sm">Stages are fixed. Management may send a project back to an earlier development stage (Stage 4 or later). Stage history is preserved.</p>
        <select className="input" value={target} onChange={(e) => setTarget(Number(e.target.value))} aria-label="Target stage">
          {NPD_STAGES.filter((s) => s.stage >= 4 && s.stage < p.stage).map((s) => <option key={s.stage} value={s.stage}>{s.stage}. {s.name}</option>)}</select>
      </Modal>
    </Card>
  );
}

export function OverviewTab({ d }: { d: NpdData }) {
  const p = d.project;
  const open = d.tasks.filter((t) => !['completed', 'cancelled'].includes(t.status));
  const pend = d.approvals.filter((a) => a.status === 'pending').length;
  const margin = ideaMargin(p.expected_price_minor, p.est_cost_minor);
  const durations = stageDurations(d.plan);
  const highRisks = d.risks.filter((r) => r.status !== 'closed' && r.probability * r.impact >= 12).length;
  return (
    <div className="space-y-4">
      <StageStepper stage={p.stage} plan={d.plan} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Open tasks" value={open.length} hint={`${d.tasks.length - open.length} done`} tone="blue" />
        <Stat label="Pending approvals" value={pend} tone={pend ? 'yellow' : 'green'} />
        <Stat label="High risks" value={highRisks} tone={highRisks ? 'coral' : 'green'} />
        <Stat label="Idea margin" value={margin === null ? '—' : `${margin}%`} hint={`${money(p.expected_price_minor, p.currency)} price`} tone="lavender" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2"><StageControls d={d} /><ControlledFields d={d} /></div>
      <Card title="Stage history">
        {!d.history.length ? <p className="muted">No stage changes yet.</p> : (
          <ol className="space-y-1 text-sm">{d.history.map((h) => <li key={h.id}>{fmtDateTime(h.created_at)} — {h.from_stage ? `Stage ${h.from_stage} → ` : 'Created at '}Stage {h.to_stage} ({npdStageName(h.to_stage)})</li>)}</ol>)}
        {durations.length > 0 && <div className="mt-3 space-y-1">{durations.map((x) => <div key={x.stage} className="flex items-center gap-2 text-xs"><span className="w-40 truncate">{x.stage}. {npdStageName(x.stage)}</span>
          <Progress value={Math.min(100, x.days * 3)} color={x.open ? 'var(--blue)' : 'var(--green)'} /><span className="w-16 text-right">{x.days}d{x.open ? ' (now)' : ''}</span></div>)}</div>}
      </Card>
    </div>
  );
}

export function BriefTab({ d }: { d: NpdData }) {
  const { update } = useMutate();
  const p = d.project;
  return (
    <Card title={<>Product brief <Badge color={IMPORTANCE_COLOR[p.strategic_importance]}>{label(p.strategic_importance)} importance</Badge></>}>
      {d.access.write ? (
        <EntityForm key={p.version} fields={IDEA_FIELDS} schema={npdIdeaSchema} initial={p}
          onSubmit={async (v) => { await update('npd_projects', p.id, v); toast.success('Brief saved'); }} />
      ) : (
        <dl className="space-y-2 text-sm">{IDEA_FIELDS.map((f) => <div key={f.name}><dt className="label">{f.label}</dt><dd className="whitespace-pre-wrap">{
          f.type === 'money' ? money((p as Record<string, unknown>)[f.name] as number | null, p.currency) : String((p as Record<string, unknown>)[f.name] ?? '—')}</dd></div>)}</dl>
      )}
    </Card>
  );
}

export function TimelineTab({ d }: { d: NpdData }) {
  const { update } = useMutate();
  const editable = d.access.govern;
  return (
    <Card title="Stage plan (planned vs actual)">
      <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
        <thead className="text-left text-xs text-muted"><tr><th className="py-1">Stage</th><th>Planned start</th><th>Planned end</th><th>Actual start</th><th>Actual end</th><th>Status</th></tr></thead>
        <tbody>{NPD_STAGES.map((s) => { const r = d.plan.find((x) => x.stage === s.stage); const late = r?.planned_end && !r.actual_end && r.planned_end < new Date().toISOString().slice(0, 10) && s.stage <= d.project.stage; return (
          <tr key={s.stage} className="border-t border-border">
            <td className="py-1.5 pr-2 font-medium">{s.stage}. {s.name}</td>
            {(['planned_start', 'planned_end'] as const).map((k) => <td key={k} className="pr-2">{r && editable
              ? <input type="date" className="input py-1" value={r[k] ?? ''} onChange={(e) => void update('npd_stage_plan', r.id, { [k]: e.target.value || null })} aria-label={`${s.name} ${k}`} />
              : fmtDate(r?.[k] ?? null)}</td>)}
            <td className="pr-2">{fmtDate(r?.actual_start?.slice(0, 10))}</td><td className="pr-2">{fmtDate(r?.actual_end?.slice(0, 10))}</td>
            <td>{late ? <span className="chip bg-coral-soft">Delayed</span> : s.stage < d.project.stage ? <span className="chip bg-green-soft">Done</span> : s.stage === d.project.stage ? <span className="chip bg-blue-soft">Current</span> : ''}</td>
          </tr>); })}</tbody></table></div>
      {!d.plan.length && <p className="muted mt-2">Plan rows are created by the server when the project syncs.</p>}
    </Card>
  );
}
