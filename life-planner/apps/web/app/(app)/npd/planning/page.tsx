'use client';
import { useState } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import { QUANTITY_UNITS, planProcurement, type NpdForecast, type NpdFormulation, type NpdFormulationItem, type NpdProject, type StockItem, type UnitConversion } from '@lp/core';
import { useMutate, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { label } from '@/lib/format';
import { exportPdf, exportXlsx, table } from '@/lib/reports';
import { EntityForm, opts, type FieldSpec } from '@/components/form';
import { Card, Empty, Modal, PageHeader, Spinner, Stat, Tabs } from '@/components/ui';

const stockFields: FieldSpec[] = [
  { name: 'item_name', label: 'Item name', type: 'text', required: true, hint: 'Must match the ingredient / final product name exactly' },
  { name: 'item_kind', label: 'Kind', type: 'select', required: true, options: opts(['finished_good', 'raw_material', 'packaging']) },
  { name: 'sku', label: 'SKU', type: 'text' },
  { name: 'qty_available', label: 'Quantity available', type: 'number', min: 0, required: true },
  { name: 'unit', label: 'Unit', type: 'select', required: true, options: opts(QUANTITY_UNITS) },
];
const convFields: FieldSpec[] = [
  { name: 'item_name', label: 'Item (blank = applies to all items)', type: 'text' },
  { name: 'from_unit', label: 'From unit', type: 'select', required: true, options: opts(QUANTITY_UNITS) },
  { name: 'to_unit', label: 'To unit', type: 'select', required: true, options: opts(QUANTITY_UNITS) },
  { name: 'factor', label: 'Factor (1 from = factor × to)', type: 'number', min: 0, required: true },
];

export default function PlanningPage() {
  const projects = useRows<NpdProject>('npd_projects');
  const forecasts = useRows<NpdForecast>('npd_forecasts');
  const formulations = useRows<NpdFormulation>('npd_formulations');
  const items = useRows<NpdFormulationItem>('npd_formulation_items');
  const stock = useRows<StockItem>('stock_items');
  const conv = useRows<UnitConversion>('unit_conversions');
  const { create, update, remove } = useMutate();
  const { org, role } = useMe();
  const [pid, setPid] = useState('');
  const [tab, setTab] = useState<'plan' | 'stock' | 'units'>('plan');
  const [modal, setModal] = useState<'stock' | 'conv' | StockItem | null>(null);
  const mine = (projects ?? []).filter((p) => p.org_id === org?.id && p.status !== 'cancelled');
  const project = mine.find((p) => p.id === pid) ?? mine.find((p) => p.stage >= 7) ?? mine[0];
  const plan = (() => {
    if (!project) return null;
    const f = (formulations ?? []).find((x) => x.project_id === project.id && x.status === 'approved');
    return planProcurement({
      productName: project.final_product_name || project.name,
      forecasts: (forecasts ?? []).filter((x) => x.project_id === project.id),
      formula: f ? { batch_size: Number(f.batch_size), batch_unit: f.batch_unit, status: f.status, items: (items ?? []).filter((i) => i.formulation_id === f.id).map((i) => ({ ingredient: i.ingredient, quantity: Number(i.quantity), unit: i.unit })) } : null,
      stock: (stock ?? []).filter((s) => s.org_id === org?.id).map((s) => ({ ...s, qty_available: Number(s.qty_available) })),
      conversions: (conv ?? []).filter((c) => c.org_id === org?.id).map((c) => ({ ...c, factor: Number(c.factor) })),
    });
  })();
  if (!projects || !stock) return <Spinner />;
  if (!org) return <Empty title="Join an organization to use supply planning" />;
  const canEdit = role !== 'viewer';
  const matTable = plan ? table('Raw material requirements', plan.materials, [
    { header: 'Material', value: (m) => m.ingredient }, { header: 'Unit', value: (m) => m.unit }, { header: 'Required', value: (m) => m.required },
    { header: 'Available', value: (m) => m.available }, { header: 'Shortage', value: (m) => m.shortage }, { header: 'Recommended purchase', value: (m) => m.recommendedPurchase },
  ], 'Recommendations only — no purchase order is issued by the system.') : null;
  return (
    <div>
      <PageHeader title="Warehouse & Procurement Planning" subtitle="Calculated from APPROVED forecasts and the APPROVED formulation only. The system recommends — it never issues purchase orders."
        actions={<Tabs tabs={[{ id: 'plan', label: 'Plan' }, { id: 'stock', label: 'Stock' }, { id: 'units', label: 'Unit conversions' }]} value={tab} onChange={setTab} />} />
      {tab === 'plan' && (!project ? <Empty title="No NPD projects yet" /> : plan && <div className="space-y-4">
        <div className="flex flex-wrap gap-2"><select className="input w-80" value={project.id} onChange={(e) => setPid(e.target.value)} aria-label="Project">
          {mine.map((p) => <option key={p.id} value={p.id}>{p.project_code ? `${p.project_code} · ` : ''}{p.final_product_name || p.name} (Stage {p.stage})</option>)}</select>
          {matTable && <><button className="btn-outline" onClick={() => void exportXlsx(`procurement-${project.name}`, [matTable])}>Excel</button>
            <button className="btn-outline" onClick={() => void exportPdf(`procurement-${project.name}`, `Procurement plan — ${plan.productName}`, [matTable], [`Forecast: ${plan.forecastQty} ${plan.unit} · Finished stock: ${plan.finishedStock} · Required production: ${plan.requiredProduction} · Batches: ${plan.batches}`])}>PDF</button></>}</div>
        {plan.warnings.length > 0 && <div className="space-y-1 rounded-xl bg-yellow-soft p-3 text-sm">{plan.warnings.map((w) => <div key={w} className="flex gap-2"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{w}</div>)}</div>}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Approved forecast" value={`${Math.round(plan.forecastQty * 100) / 100} ${plan.unit}`} tone="blue" />
          <Stat label="Finished goods in stock" value={`${Math.round(plan.finishedStock * 100) / 100} ${plan.unit}`} tone="green" />
          <Stat label="Required production" value={`${Math.round(plan.requiredProduction * 100) / 100} ${plan.unit}`} tone="yellow" />
          <Stat label="Batches" value={plan.batches} tone="lavender" />
        </div>
        <Card title="Raw material & packaging requirements">
          {!plan.materials.length ? <p className="muted">Needs an approved formulation with ingredients.</p> : (
            <table className="w-full text-sm"><thead className="text-left text-xs text-muted"><tr><th>Material</th><th>Required</th><th>Available</th><th>Shortage</th><th>Recommended purchase</th></tr></thead>
              <tbody>{plan.materials.map((m) => <tr key={m.ingredient} className="border-t border-border"><td className="py-1.5 font-medium">{m.ingredient}</td><td>{m.required} {m.unit}</td><td>{m.available} {m.unit}</td>
                <td className={m.shortage > 0 ? 'font-semibold text-coral' : ''}>{m.shortage} {m.unit}</td><td>{m.recommendedPurchase > 0 ? `${m.recommendedPurchase} ${m.unit}` : '—'}</td></tr>)}</tbody></table>)}
          <p className="mt-3 text-xs text-muted">Purchase orders issued: none. Raise POs in your procurement system with the required authorization.</p>
        </Card>
      </div>)}
      {tab === 'stock' && <Card title="Stock on hand" actions={canEdit && <button className="btn-outline text-xs" onClick={() => setModal('stock')}><Plus size={12} /> Item</button>}>
        {!stock.filter((s) => s.org_id === org.id).length ? <p className="muted">No stock items recorded.</p> : (
          <table className="w-full text-sm"><thead className="text-left text-xs text-muted"><tr><th>Item</th><th>Kind</th><th>SKU</th><th>Available</th><th /></tr></thead>
            <tbody>{stock.filter((s) => s.org_id === org.id).map((s) => <tr key={s.id} className="border-t border-border"><td className="py-1.5 font-medium">{s.item_name}</td><td>{label(s.item_kind)}</td><td>{s.sku ?? '—'}</td>
              <td>{canEdit ? <input type="number" className="input w-28 py-1" defaultValue={s.qty_available} onBlur={(e) => Number(e.target.value) !== Number(s.qty_available) && void update('stock_items', s.id, { qty_available: Number(e.target.value) })} aria-label={`${s.item_name} quantity`} /> : s.qty_available} {s.unit}</td>
              <td className="text-right">{canEdit && <button className="text-xs text-coral" onClick={() => void remove('stock_items', s.id)}>Remove</button>}</td></tr>)}</tbody></table>)}
      </Card>}
      {tab === 'units' && <Card title="Unit conversion rules" actions={canEdit && <button className="btn-outline text-xs" onClick={() => setModal('conv')}><Plus size={12} /> Rule</button>}>
        <p className="mb-2 text-xs text-muted">Built in: kg↔g, ton↔kg, liter↔ml. Packaging units (plates, cartons, units) always need an explicit rule — the system never guesses.</p>
        {!(conv ?? []).filter((c) => c.org_id === org.id).length ? <p className="muted">No custom rules.</p> : (conv ?? []).filter((c) => c.org_id === org.id).map((c) => (
          <div key={c.id} className="flex items-center gap-2 border-t border-border py-1.5 text-sm"><span className="flex-1">1 {c.from_unit} = {c.factor} {c.to_unit}{c.item_name ? ` (for ${c.item_name})` : ' (all items)'}</span>
            {canEdit && <button className="text-xs text-coral" onClick={() => void remove('unit_conversions', c.id)}>Remove</button>}</div>))}
      </Card>}
      <Modal open={modal === 'stock'} onClose={() => setModal(null)} title="Stock item">
        <EntityForm fields={stockFields} initial={{ item_kind: 'raw_material', unit: 'kg', qty_available: 0 }} onCancel={() => setModal(null)}
          onSubmit={async (v) => { await create('stock_items', { ...v, org_id: org.id }); setModal(null); }} />
      </Modal>
      <Modal open={modal === 'conv'} onClose={() => setModal(null)} title="Unit conversion rule">
        <EntityForm fields={convFields} initial={{ from_unit: 'carton', to_unit: 'unit', factor: 12 }} onCancel={() => setModal(null)}
          extraValidate={(v) => (v.from_unit === v.to_unit ? { to_unit: 'Choose a different unit' } : !(Number(v.factor) > 0) ? { factor: 'Must be greater than zero' } : ({} as Record<string, string>))}
          onSubmit={async (v) => { await create('unit_conversions', { ...v, org_id: org.id }); setModal(null); }} />
      </Modal>
    </div>
  );
}
