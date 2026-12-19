'use client';
import { useMemo, useState } from 'react';
import { Lock, Plus } from 'lucide-react';
import {
  COSTING_CATEGORIES, CURRENCIES, QUANTITY_UNITS, compareCostings, computeCosting, costingLineSchema, fromMinor, toMinor, lineTotal, npdSampleSchema, today,
  type NpdCosting, type NpdFormulation, type NpdSample,
} from '@lp/core';
import { useMutate } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, label, money } from '@/lib/format';
import { EntityForm, opts, type FieldSpec } from '../form';
import { Attachments, Comments } from '../collab';
import { Badge, Card, Empty, Modal, Stat, Tabs } from '../ui';
import { APPROVAL_COLOR, type NpdData } from './data';
import { RequestApprovalButton, useRequestApproval } from './approvals';

const editableStatus = (s: string) => ['draft', 'rejected', 'changes_requested'].includes(s);
const deptId = (me: ReturnType<typeof useMe>, code: string) => me.departments.find((d) => d.code === code)?.id ?? null;

// ------------------------------- Samples -------------------------------
export function SamplesTab({ d }: { d: NpdData }) {
  const { create, update } = useMutate();
  const me = useMe();
  const request = useRequestApproval();
  const [edit, setEdit] = useState<NpdSample | 'new' | null>(null);
  const [view, setView] = useState<NpdSample | null>(null);
  const [result, setResult] = useState({ k: '', v: '' });
  const p = d.project;
  const fields: FieldSpec[] = [
    { name: 'sample_code', label: 'Sample code', type: 'text', required: true },
    { name: 'version_no', label: 'Version', type: 'int', min: 1, required: true },
    { name: 'sample_date', label: 'Sample date', type: 'date', required: true },
    { name: 'formulation_id', label: 'Formulation', type: 'select', options: d.formulations.map((f) => ({ value: f.id, label: `${f.name} v${f.version_no} (${label(f.status)})` })) },
    { name: 'ingredients', label: 'Ingredients', type: 'textarea', rows: 2 },
    { name: 'currency', label: 'Currency', type: 'select', required: true, options: opts(CURRENCIES) },
    { name: 'cost_minor', label: 'Sample cost', type: 'money', currencyField: 'currency' },
    { name: 'quality_evaluation', label: 'Quality evaluation', type: 'textarea', rows: 2 },
    { name: 'feedback', label: 'Feedback', type: 'textarea', rows: 2 },
  ];
  const nextVersion = Math.max(0, ...d.samples.map((s) => s.version_no)) + 1;
  return (
    <div className="space-y-3">
      <div className="flex justify-end">{d.access.write && <button className="btn-primary" onClick={() => setEdit('new')}><Plus size={14} /> New sample</button>}</div>
      {!d.samples.length ? <Empty title="No samples yet" hint="Record each sample version with test results and feedback, then submit it for approval." /> : (
        <div className="card overflow-x-auto p-0"><table className="w-full min-w-[720px] text-sm">
          <thead className="bg-surface-2 text-left text-xs text-muted"><tr>{['Code', 'Version', 'Date', 'Formulation', 'Cost', 'Status', ''].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{d.samples.map((s) => { const f = d.formulations.find((x) => x.id === s.formulation_id); return (
            <tr key={s.id} className="border-t border-border">
              <td className="px-3 py-2 font-medium"><button className="text-blue" onClick={() => setView(s)}>{s.sample_code}</button></td><td className="px-3 py-2">v{s.version_no}</td>
              <td className="px-3 py-2">{fmtDate(s.sample_date)}</td><td className="px-3 py-2">{f ? `${f.name} v${f.version_no}` : '—'}</td>
              <td className="px-3 py-2">{money(s.cost_minor, s.currency)}</td><td className="px-3 py-2"><Badge color={APPROVAL_COLOR[s.status]}>{label(s.status)}</Badge></td>
              <td className="px-3 py-2 text-right">
                {d.access.write && editableStatus(s.status) && <button className="btn-ghost text-xs" onClick={() => setEdit(s)}>Edit</button>}
                {d.access.write && s.status === 'draft' && s.version > 0 && <RequestApprovalButton label="Submit for approval" departments={me.departments} defaultDept={deptId(me, 'QA')}
                  people={me.orgMembers.map((m) => ({ value: m.user_id, label: me.personName(m.user_id) }))}
                  onRequest={async (o) => { await update('npd_samples', s.id, { status: 'submitted' }); await request({ project_id: p.id, org_id: p.org_id, stage: p.stage, subject_type: 'sample', subject_id: s.id, title: `Sample ${s.sample_code} v${s.version_no}`, ...o }); }} />}
              </td></tr>); })}</tbody></table></div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'New sample' : 'Edit sample'} wide>
        {edit && <EntityForm fields={fields} schema={npdSampleSchema} onCancel={() => setEdit(null)}
          initial={edit === 'new' ? { project_id: p.id, sample_code: `${p.project_code ?? 'S'}-${String(nextVersion).padStart(2, '0')}`, version_no: nextVersion, sample_date: today(), currency: p.currency, status: 'draft' } : edit}
          onSubmit={async (v) => { const values = { ...v, project_id: p.id, status: 'draft' }; if (edit === 'new') await create('npd_samples', { ...values, test_results: {} }); else await update('npd_samples', edit.id, values); setEdit(null); }} />}
      </Modal>
      {view && (
        <Modal open onClose={() => setView(null)} title={`Sample ${view.sample_code} v${view.version_no}`} wide>
          <SampleDetail s={d.samples.find((x) => x.id === view.id) ?? view} editable={d.access.write && editableStatus(view.status)} result={result} setResult={setResult} orgId={p.org_id} />
        </Modal>
      )}
    </div>
  );
}

function SampleDetail({ s, editable, result, setResult, orgId }: { s: NpdSample; editable: boolean; result: { k: string; v: string }; setResult: (r: { k: string; v: string }) => void; orgId: string }) {
  const { update } = useMutate();
  const [tab, setTab] = useState<'results' | 'comments' | 'files'>('results');
  const results = (s.test_results ?? {}) as Record<string, string>;
  return (
    <div className="space-y-3">
      <Tabs tabs={[{ id: 'results', label: 'Test results' }, { id: 'comments', label: 'Comments' }, { id: 'files', label: 'Photos & files' }]} value={tab} onChange={setTab} />
      {tab === 'results' && <div className="space-y-2 text-sm">
        {Object.keys(results).length === 0 && <p className="muted">No test results recorded.</p>}
        {Object.entries(results).map(([k, v]) => <div key={k} className="flex justify-between rounded-lg bg-surface-2 px-3 py-1.5"><span className="font-medium">{k}</span><span>{v}</span>
          {editable && <button className="text-xs text-coral" onClick={() => { const { [k]: _drop, ...rest } = results; void _drop; void update('npd_samples', s.id, { test_results: rest }); }}>Remove</button>}</div>)}
        {editable && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!result.k.trim()) return; void update('npd_samples', s.id, { test_results: { ...results, [result.k.trim()]: result.v.trim() } }); setResult({ k: '', v: '' }); }}>
          <input className="input" placeholder="Test (e.g. Moisture %)" value={result.k} onChange={(e) => setResult({ ...result, k: e.target.value })} />
          <input className="input" placeholder="Result" value={result.v} onChange={(e) => setResult({ ...result, v: e.target.value })} /><button className="btn-outline">Add</button></form>}
        {s.quality_evaluation && <p><b>Quality:</b> {s.quality_evaluation}</p>}{s.feedback && <p><b>Feedback:</b> {s.feedback}</p>}
      </div>}
      {tab === 'comments' && <Comments entityType="npd_sample" entityId={s.id} orgId={orgId} />}
      {tab === 'files' && <Attachments entityType="npd_sample" entityId={s.id} orgId={orgId} />}
    </div>
  );
}

// ---------------------------- Formulations -----------------------------
export function SpecsTab({ d }: { d: NpdData }) {
  const { create, update, remove } = useMutate();
  const me = useMe();
  const request = useRequestApproval();
  const p = d.project;
  const [sel, setSel] = useState<string | null>(d.formulations[0]?.id ?? null);
  const [row, setRow] = useState({ ingredient: '', quantity: '', unit: 'kg', specification: '' });
  const f = d.formulations.find((x) => x.id === sel) ?? d.formulations[0];
  const items = f ? d.formulationItems.filter((i) => i.formulation_id === f.id).sort((a, b) => a.sort_order - b.sort_order) : [];
  const locked = f ? !editableStatus(f.status) : true;

  const newVersion = async (from?: NpdFormulation) => {
    const v = Math.max(0, ...d.formulations.map((x) => x.version_no)) + 1;
    const created = await create('npd_formulations', { project_id: p.id, name: from?.name ?? `${p.name} formula`, version_no: v, batch_size: from?.batch_size ?? 100,
      batch_unit: from?.batch_unit ?? 'kg', status: 'draft', notes: from ? `Copied from v${from.version_no}` : null, rnd_engineer_id: from?.rnd_engineer_id ?? me.user.id });
    if (from) for (const it of d.formulationItems.filter((i) => i.formulation_id === from.id)) {
      await create('npd_formulation_items', { formulation_id: created.id, ingredient: it.ingredient, quantity: it.quantity, unit: it.unit, unit_cost_minor: it.unit_cost_minor, specification: it.specification, sort_order: it.sort_order });
    }
    setSel(created.id);
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-72" value={f?.id ?? ''} onChange={(e) => setSel(e.target.value)} aria-label="Formulation version">
          {d.formulations.map((x) => <option key={x.id} value={x.id}>{x.name} · v{x.version_no} · {label(x.status)}</option>)}</select>
        {d.access.write && <button className="btn-outline" onClick={() => void newVersion(f)}><Plus size={14} /> {f ? 'New version (copy)' : 'First formulation'}</button>}
      </div>
      {!f ? <Empty title="No formulation yet" hint="Create the first formulation to record ingredients, quantities and specifications." /> : (
        <Card title={<span className="inline-flex items-center gap-2">{f.name} v{f.version_no} <Badge color={APPROVAL_COLOR[f.status]}>{label(f.status)}</Badge>{locked && <Lock size={13} />}</span>}
          actions={d.access.write && f.status === 'draft' && f.version > 0 && items.length > 0 && <RequestApprovalButton label="Submit for approval" departments={me.departments} defaultDept={deptId(me, 'RND')}
            people={me.orgMembers.map((m) => ({ value: m.user_id, label: me.personName(m.user_id) }))}
            onRequest={async (o) => { await update('npd_formulations', f.id, { status: 'submitted' }); await request({ project_id: p.id, org_id: p.org_id, stage: p.stage, subject_type: 'formulation', subject_id: f.id, title: `Formulation ${f.name} v${f.version_no}`, ...o }); }} />}>
          {locked && <p className="mb-2 rounded-xl bg-surface-2 p-2 text-xs">{f.status === 'approved' ? 'Approved formulations are locked. Create a new version to change it — the approved one is never overwritten.' : f.status === 'submitted' ? 'Submitted for approval — locked until a decision is recorded.' : 'Superseded by a newer approved version.'}</p>}
          <div className="mb-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <label className="label col-span-1">Batch size<input className="input mt-1" type="number" disabled={locked} defaultValue={f.batch_size} onBlur={(e) => Number(e.target.value) > 0 && void update('npd_formulations', f.id, { batch_size: Number(e.target.value) })} /></label>
            <label className="label">Batch unit<select className="input mt-1" disabled={locked} value={f.batch_unit} onChange={(e) => void update('npd_formulations', f.id, { batch_unit: e.target.value })}>{QUANTITY_UNITS.map((u) => <option key={u}>{u}</option>)}</select></label>
            <label className="label col-span-2">R&amp;D engineer<select className="input mt-1" disabled={locked} value={f.rnd_engineer_id ?? ''} onChange={(e) => void update('npd_formulations', f.id, { rnd_engineer_id: e.target.value || null })}>
              <option value="">—</option>{me.orgMembers.map((m) => <option key={m.user_id} value={m.user_id}>{me.personName(m.user_id)}</option>)}</select></label>
          </div>
          <table className="w-full text-sm"><thead className="text-left text-xs text-muted"><tr><th>Ingredient</th><th>Qty / batch</th><th>Unit</th><th>Specification</th><th /></tr></thead>
            <tbody>{items.map((i) => <tr key={i.id} className="border-t border-border"><td className="py-1.5">{i.ingredient}</td><td>{i.quantity}</td><td>{i.unit}</td><td className="text-muted">{i.specification}</td>
              <td className="text-right">{!locked && <button className="text-xs text-coral" onClick={() => void remove('npd_formulation_items', i.id)}>Remove</button>}</td></tr>)}</tbody></table>
          {!locked && <form className="mt-2 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const q = Number(row.quantity); if (!row.ingredient.trim() || !(q > 0)) return;
            void create('npd_formulation_items', { formulation_id: f.id, ingredient: row.ingredient.trim(), quantity: q, unit: row.unit, specification: row.specification.trim() || null, sort_order: items.length }); setRow({ ...row, ingredient: '', quantity: '', specification: '' }); }}>
            <input className="input min-w-40 flex-1" placeholder="Ingredient" value={row.ingredient} onChange={(e) => setRow({ ...row, ingredient: e.target.value })} />
            <input className="input w-28" type="number" step="any" placeholder="Qty" value={row.quantity} onChange={(e) => setRow({ ...row, quantity: e.target.value })} />
            <select className="input w-24" value={row.unit} onChange={(e) => setRow({ ...row, unit: e.target.value })} aria-label="Unit">{QUANTITY_UNITS.map((u) => <option key={u}>{u}</option>)}</select>
            <input className="input min-w-40 flex-1" placeholder="Specification (optional)" value={row.specification} onChange={(e) => setRow({ ...row, specification: e.target.value })} />
            <button className="btn-outline">Add</button></form>}
        </Card>
      )}
    </div>
  );
}

// ------------------------------- Costing -------------------------------
const toInput = (c: NpdCosting, lines: NpdData['costingLines']) => ({ currency: c.currency, output_qty: Number(c.output_qty), selling_price_minor: c.selling_price_minor,
  lines: lines.filter((l) => l.costing_id === c.id).map((l) => ({ ...l, quantity: Number(l.quantity) })) });

export function CostingTab({ d }: { d: NpdData }) {
  const { create, update, remove } = useMutate();
  const me = useMe();
  const request = useRequestApproval();
  const p = d.project;
  const [sel, setSel] = useState<string | null>(d.costings[0]?.id ?? null);
  const [addOpen, setAddOpen] = useState(false);
  const c = d.costings.find((x) => x.id === sel) ?? d.costings[0];
  const lines = c ? d.costingLines.filter((l) => l.costing_id === c.id) : [];
  const locked = c ? !editableStatus(c.status) : true;
  const result = useMemo(() => { try { return c ? computeCosting(toInput(c, d.costingLines)) : null; } catch { return null; } }, [c, d.costingLines]);
  const estimated = d.costings.find((x) => x.kind === 'estimated' && x.status === 'approved') ?? d.costings.find((x) => x.kind === 'estimated');
  const actual = d.costings.find((x) => x.kind === 'actual');
  const cmp = useMemo(() => { try { return estimated && actual ? compareCostings(toInput(estimated, d.costingLines), toInput(actual, d.costingLines)) : null; } catch (e) { return { error: (e as Error).message }; } }, [estimated, actual, d.costingLines]);

  const newVersion = async (kind: 'estimated' | 'actual', from?: NpdCosting) => {
    const v = Math.max(0, ...d.costings.map((x) => x.version_no)) + 1;
    const created = await create('npd_costings', { project_id: p.id, kind, version_no: v, currency: from?.currency ?? p.currency, output_qty: from?.output_qty ?? 1, output_unit: from?.output_unit ?? 'unit',
      selling_price_minor: from?.selling_price_minor ?? p.expected_price_minor, status: 'draft', notes: from ? `Copied from v${from.version_no}` : null });
    if (from) for (const l of d.costingLines.filter((x) => x.costing_id === from.id)) await create('npd_costing_lines', { costing_id: created.id, category: l.category, label: l.label, quantity: l.quantity, unit: l.unit, unit_cost_minor: l.unit_cost_minor, is_variable: l.is_variable });
    setSel(created.id);
  };
  const lineFields: FieldSpec[] = [
    { name: 'category', label: 'Category', type: 'select', required: true, options: opts(COSTING_CATEGORIES) },
    { name: 'label', label: 'Item', type: 'text', required: true },
    { name: 'quantity', label: 'Quantity (per output batch)', type: 'number', required: true, min: 0 },
    { name: 'unit', label: 'Unit', type: 'select', required: true, options: opts(QUANTITY_UNITS) },
    { name: 'unit_cost_minor', label: 'Unit cost', type: 'money', currency: c?.currency ?? p.currency, required: true },
    { name: 'is_variable', label: 'Variable cost', type: 'checkbox', placeholder: 'Varies with volume (uncheck for fixed costs)' },
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-72" value={c?.id ?? ''} onChange={(e) => setSel(e.target.value)} aria-label="Costing version">
          {d.costings.map((x) => <option key={x.id} value={x.id}>v{x.version_no} · {label(x.kind)} · {label(x.status)}</option>)}</select>
        {d.access.write && <><button className="btn-outline" onClick={() => void newVersion('estimated', c)}><Plus size={14} /> Estimated version</button>
          <button className="btn-outline" onClick={() => void newVersion('actual', c)}><Plus size={14} /> Actual version</button></>}
      </div>
      {!c ? <Empty title="No costing yet" hint="Build an estimated costing from raw materials, packaging, labor and overhead." /> : (<>
        <Card title={<span className="inline-flex items-center gap-2">Costing v{c.version_no} · {label(c.kind)} <Badge color={APPROVAL_COLOR[c.status]}>{label(c.status)}</Badge>{locked && <Lock size={13} />}</span>}
          actions={<div className="flex gap-2">{!locked && <button className="btn-outline text-xs" onClick={() => setAddOpen(true)}><Plus size={12} /> Line</button>}
            {d.access.write && c.status === 'draft' && c.version > 0 && lines.length > 0 && <RequestApprovalButton label="Submit for approval" departments={me.departments} defaultDept={deptId(me, 'FIN')}
              people={me.orgMembers.map((m) => ({ value: m.user_id, label: me.personName(m.user_id) }))}
              onRequest={async (o) => { await update('npd_costings', c.id, { status: 'submitted' }); await request({ project_id: p.id, org_id: p.org_id, stage: p.stage, subject_type: 'costing', subject_id: c.id, title: `Costing v${c.version_no} (${c.kind})`, ...o }); }} />}</div>}>
          {locked && <p className="mb-2 rounded-xl bg-surface-2 p-2 text-xs">This costing is locked. Create a new version to revise it — costing records are never overwritten.</p>}
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label className="label">Output quantity<input className="input mt-1" type="number" disabled={locked} defaultValue={c.output_qty} onBlur={(e) => Number(e.target.value) > 0 && void update('npd_costings', c.id, { output_qty: Number(e.target.value) })} /></label>
            <label className="label">Output unit<select className="input mt-1" disabled={locked} value={c.output_unit} onChange={(e) => void update('npd_costings', c.id, { output_unit: e.target.value })}>{QUANTITY_UNITS.map((u) => <option key={u}>{u}</option>)}</select></label>
            <label className="label">Currency<select className="input mt-1" disabled={locked || lines.length > 0} value={c.currency} onChange={(e) => void update('npd_costings', c.id, { currency: e.target.value })}>{CURRENCIES.map((u) => <option key={u}>{u}</option>)}</select></label>
            <label className="label">Selling price / unit<input className="input mt-1" type="number" step="any" disabled={locked} defaultValue={c.selling_price_minor != null ? fromMinor(c.selling_price_minor, c.currency) : ''}
              onBlur={(e) => void update('npd_costings', c.id, { selling_price_minor: e.target.value === '' ? null : toMinor(Number(e.target.value), c.currency) })} /></label>
          </div>
          <table className="w-full text-sm"><thead className="text-left text-xs text-muted"><tr><th>Category</th><th>Item</th><th>Qty</th><th>Unit cost</th><th>Total</th><th>Type</th><th /></tr></thead>
            <tbody>{lines.map((l) => <tr key={l.id} className="border-t border-border"><td className="py-1.5">{label(l.category)}</td><td>{l.label}</td><td>{l.quantity} {l.unit}</td>
              <td>{money(l.unit_cost_minor, c.currency)}</td><td>{money(lineTotal({ ...l, quantity: Number(l.quantity) }), c.currency)}</td><td className="text-xs">{l.is_variable ? 'Variable' : 'Fixed'}</td>
              <td className="text-right">{!locked && <button className="text-xs text-coral" onClick={() => void remove('npd_costing_lines', l.id)}>Remove</button>}</td></tr>)}</tbody></table>
        </Card>
        {result && <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Total cost" value={money(result.totalCostMinor, c.currency)} tone="blue" />
          <Stat label={`Cost per ${c.output_unit}`} value={money(result.unitCostMinor, c.currency)} tone="lavender" />
          <Stat label="Gross profit / unit" value={money(result.grossProfitPerUnitMinor, c.currency)} tone="green" />
          <Stat label="Gross margin" value={result.grossMarginPct === null ? '—' : `${result.grossMarginPct}%`} tone={result.grossMarginPct !== null && result.grossMarginPct < 20 ? 'coral' : 'green'} />
          <Stat label="Contribution margin" value={result.contributionMarginPct === null ? '—' : `${result.contributionMarginPct}%`} hint={result.markupPct !== null ? `Markup ${result.markupPct}%` : undefined} tone="yellow" />
        </div>}
        {cmp && <Card title="Estimated vs actual">{'error' in cmp ? <p className="text-sm text-coral">{cmp.error}</p> : (
          <table className="w-full text-sm"><thead className="text-left text-xs text-muted"><tr><th>Measure</th><th>Estimated</th><th>Actual</th><th>Variance</th></tr></thead><tbody>
            <tr className="border-t border-border"><td className="py-1">Unit cost</td><td>{money(cmp.unitCost.estimated, c.currency)}</td><td>{money(cmp.unitCost.actual, c.currency)}</td><td className={cmp.unitCost.diff > 0 ? 'text-coral' : 'text-green'}>{cmp.unitCost.pct ?? '—'}%</td></tr>
            <tr className="border-t border-border"><td className="py-1">Gross margin</td><td>{cmp.margin.estimated ?? '—'}%</td><td>{cmp.margin.actual ?? '—'}%</td><td /></tr>
            {Object.entries(cmp.byCategory).filter(([, v]) => v.estimated || v.actual).map(([k, v]) => <tr key={k} className="border-t border-border"><td className="py-1">{label(k)}</td><td>{money(v.estimated, c.currency)}</td><td>{money(v.actual, c.currency)}</td><td className={v.diff > 0 ? 'text-coral' : 'text-green'}>{v.pct ?? '—'}%</td></tr>)}
          </tbody></table>)}</Card>}
      </>)}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add costing line">
        {c && <EntityForm fields={lineFields} schema={costingLineSchema} initial={{ category: 'raw_material', unit: 'kg', quantity: 1, is_variable: true }} onCancel={() => setAddOpen(false)}
          onSubmit={async (v) => { await create('npd_costing_lines', { ...v, costing_id: c.id }); setAddOpen(false); }} />}
      </Modal>
    </div>
  );
}
