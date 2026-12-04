'use client';
import { useState } from 'react';
import { DataTable } from '@/components/DataTable';
import { Badge, Button, Card, ErrorBox, Field, Input, Kpi, PageHeader, Select, toast } from '@/components/ui';
import { api, download, qs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { addDays, LK, todayCairo, useLookup } from '@/lib/lookups';

type Kind = 'daily' | 'coordinators' | 'branches' | 'products';
export default function Reports() {
  const { t, n, fmtNum, fmtDate, err } = useI18n();
  const { can } = useAuth();
  const [kind, setKind] = useState<Kind>('daily');
  const [f, setF] = useState<Record<string, string>>({ from: addDays(todayCairo(), -6), to: todayCairo() });
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const areas = useLookup<any>(LK.areas), coords = useLookup<any>(LK.coordinators), sups = useLookup<any>(LK.supervisors), branches = useLookup<any>(LK.branches), cats = useLookup<any>(LK.categories), skus = useLookup<any>(LK.skus);
  const run = async (k = kind) => { setBusy(true); setError(null); try { setData(await api.get(`/reports/${k}${qs(f)}`)); } catch (e) { setError(e); setData(null); } finally { setBusy(false); } };
  const exp = (fmt: string) => download(`/reports/${kind}${qs({ ...f, format: fmt })}`, `mafaza-${kind}-${f.from}_${f.to}.${fmt}`).catch((e) => toast(err(e), 'err'));
  const pct = (v: number | null) => (v === null || v === undefined ? '—' : `${fmtNum(v, 1)}%`);
  const N = (v: number) => <span className="num">{fmtNum(v)}</span>;
  const columns: Record<Kind, any[]> = {
    daily: [
      { key: 'date', header: t('date') }, { key: 'a', header: t('kpi.activeCoordinators'), render: (r: any) => N(r.activeCoordinators) },
      { key: 'lc', header: t('rep.loginCompliance'), render: (r: any) => `${pct(r.loginCompliance)} (${r.loggedInScheduled}/${r.scheduledCoordinators})` },
      { key: 'v', header: t('kpi.scheduledVisits'), render: (r: any) => `${r.completedVisits}/${r.plannedVisits} · ${pct(r.visitCompletionRate)}` }, { key: 'm', header: t('kpi.missedVisits'), render: (r: any) => N(r.missedVisits) },
      { key: 's', header: t('kpi.stock'), render: (r: any) => N(r.stockRecords) }, { key: 'o', header: t('kpi.oos'), render: (r: any) => N(r.oosRecords) },
      { key: 'g', header: t('kpi.geoViolations'), render: (r: any) => N(r.geoViolations) }, { key: 'x', header: t('kpi.suspicious'), render: (r: any) => N(r.suspiciousActivities) }, { key: 'q', header: t('kpi.quarantined'), render: (r: any) => N(r.quarantinedSyncEvents) },
    ],
    coordinators: [
      { key: 'n', header: t('coordinator'), render: (r: any) => <span>{n(r)}<br /><span className="text-xs text-slate-500">{r.employeeId} · {n(r, 'areaName')}</span></span> },
      { key: 'd', header: t('rep.days'), render: (r: any) => `${r.daysWorked}/${r.scheduledWorkingDays}` }, { key: 'lc', header: t('rep.loginCompliance'), render: (r: any) => pct(r.loginCompliance) }, { key: 'ot', header: t('rep.onTime'), render: (r: any) => pct(r.onTimeRate) },
      { key: 'v', header: t('kpi.scheduledVisits'), render: (r: any) => `${r.completedVisits}/${r.assignedVisits} · ${pct(r.visitCompletionRate)}` }, { key: 'm', header: t('kpi.missedVisits'), render: (r: any) => N(r.missedVisits) },
      { key: 'l', header: t('visits.late'), render: (r: any) => N(r.lateVisits) }, { key: 'avg', header: t('rep.avgVisit'), render: (r: any) => r.avgVisitDurationMin ?? '—' },
      { key: 's', header: t('kpi.stock'), render: (r: any) => N(r.stockTransactions) }, { key: 'o', header: t('kpi.oos'), render: (r: any) => N(r.oosTransactions) },
      { key: 'loc', header: t('rep.locCompliance'), render: (r: any) => pct(r.locationCompliance) }, { key: 'q', header: t('rep.dq'), render: (r: any) => r.dataQualityFlags ? <Badge value="WARNING" label={String(r.dataQualityFlags)} /> : '0' },
    ],
    branches: [
      { key: 'b', header: t('branch'), render: (r: any) => <span>{r.branchCode} · {n(r, 'branchName')}<br /><span className="text-xs text-slate-500">{n(r, 'areaName')} · {r.chain ?? ''}</span></span> },
      { key: 'lv', header: t('lastSeen'), render: (r: any) => <span className="text-xs">{fmtDate(r.lastVisitAt)}</span> }, { key: 'v', header: t('kpi.scheduledVisits'), render: (r: any) => `${r.completedVisits}/${r.plannedVisits}` },
      { key: 't', header: t('rep.validChecks'), render: (r: any) => N(r.totalChecks) }, { key: 'a', header: t('st.AVAILABLE'), render: (r: any) => N(r.availableChecks) }, { key: 'o', header: t('nav.oos'), render: (r: any) => N(r.oosChecks) },
      { key: 'nl', header: t('st.NOT_LISTED'), render: (r: any) => N(r.notListedChecks) },
      { key: 'ar', header: t('rep.availability'), render: (r: any) => <b className={r.availabilityRate !== null && r.availabilityRate < 80 ? 'text-red-700' : 'text-emerald-700'}>{pct(r.availabilityRate)}</b> }, { key: 'or', header: t('rep.oosRate'), render: (r: any) => pct(r.oosRate) },
    ],
    products: [
      { key: 's', header: t('sku'), render: (r: any) => <span>{r.skuCode}<br /><span className="text-xs text-slate-500">{n(r, 'productName')} · {n(r, 'categoryName')}</span></span> },
      { key: 't', header: t('rep.validChecks'), render: (r: any) => N(r.totalChecks) }, { key: 'a', header: t('st.AVAILABLE'), render: (r: any) => N(r.availableChecks) }, { key: 'o', header: t('nav.oos'), render: (r: any) => N(r.oosChecks) },
      { key: 'ar', header: t('rep.availability'), render: (r: any) => <b className={r.availabilityRate !== null && r.availabilityRate < 80 ? 'text-red-700' : 'text-emerald-700'}>{pct(r.availabilityRate)}</b> }, { key: 'or', header: t('rep.oosRate'), render: (r: any) => pct(r.oosRate) },
      { key: 'bc', header: t('branches'), render: (r: any) => `${r.branchesOos}/${r.branchesChecked}` },
      { key: 'd', header: t('rep.distribution'), render: (r: any) => <span className="text-xs">{(r.distribution ?? []).slice(0, 4).map((x: any) => `${x.branch}: ${x.oos}/${x.checks}`).join(' · ')}</span> },
    ],
  };
  const T = data?.totals;
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div>
      <PageHeader title={t('nav.reports')} actions={data && can('reports.export') && <>
        <Button variant="secondary" onClick={() => exp('xlsx')}>{t('exportXlsx')}</Button><Button variant="secondary" onClick={() => exp('csv')}>{t('exportCsv')}</Button><Button variant="secondary" onClick={() => exp('pdf')}>{t('exportPdf')}</Button>
      </>}><p className="text-xs text-slate-500">{t('reports.formula')}</p></PageHeader>
      <div className="mb-3 flex flex-wrap gap-1 border-b">
        {(['daily', 'coordinators', 'branches', 'products'] as Kind[]).map((k) => <button key={k} onClick={() => { setKind(k); setData(null); }} className={`-mb-px border-b-2 px-3 py-2 text-sm ${kind === k ? 'border-brand-600 font-semibold text-brand-700' : 'border-transparent text-slate-600'}`}>{t(`reports.${k}`)}</button>)}
      </div>
      <Card className="mb-3">
        <div className="grid items-end gap-2 md:grid-cols-4 xl:grid-cols-8">
          <Field label={t('from')}><Input type="date" value={f.from} onChange={(e) => set('from', e.target.value)} /></Field>
          <Field label={t('to')}><Input type="date" value={f.to} onChange={(e) => set('to', e.target.value)} /></Field>
          <Field label={t('area')}><Select value={f.areaId ?? ''} onChange={(e) => set('areaId', e.target.value)} placeholder={t('all')} options={areas.map((a) => ({ value: a.id, label: n(a) }))} /></Field>
          <Field label={t('supervisor')}><Select value={f.supervisorId ?? ''} onChange={(e) => set('supervisorId', e.target.value)} placeholder={t('all')} options={sups.map((a) => ({ value: a.id, label: n(a, 'fullName') }))} /></Field>
          <Field label={t('coordinator')}><Select value={f.coordinatorId ?? ''} onChange={(e) => set('coordinatorId', e.target.value)} placeholder={t('all')} options={coords.map((a) => ({ value: a.id, label: n(a, 'fullName') }))} /></Field>
          {(kind === 'branches' || kind === 'products') && <Field label={t('branch')}><Select value={f.branchId ?? ''} onChange={(e) => set('branchId', e.target.value)} placeholder={t('all')} options={branches.map((a) => ({ value: a.id, label: n(a) }))} /></Field>}
          {(kind === 'branches' || kind === 'products') && <Field label={t('category')}><Select value={f.categoryId ?? ''} onChange={(e) => set('categoryId', e.target.value)} placeholder={t('all')} options={cats.map((a) => ({ value: a.id, label: n(a) }))} /></Field>}
          {kind === 'products' && <Field label={t('sku')}><Select value={f.skuId ?? ''} onChange={(e) => set('skuId', e.target.value)} placeholder={t('all')} options={skus.map((a) => ({ value: a.id, label: a.skuCode }))} /></Field>}
          <Button onClick={() => run()} busy={busy}>{t('apply')}</Button>
        </div>
      </Card>
      <ErrorBox error={error} />
      {data && (
        <>
          <p className="mb-2 text-xs text-slate-500">{t('reports.generated', { at: fmtDate(data.generatedAt) })} · {data.from} → {data.to}</p>
          {T && (kind === 'branches' || kind === 'products') && <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-5">
            <Kpi label={t('rep.validChecks')} value={fmtNum(T.totalChecks)} /><Kpi label={t('st.AVAILABLE')} value={fmtNum(T.availableChecks)} tone="green" /><Kpi label={t('nav.oos')} value={fmtNum(T.oosChecks)} tone="red" />
            <Kpi label={t('rep.availability')} value={pct(T.availabilityRate)} tone="green" /><Kpi label={t('rep.oosRate')} value={pct(T.oosRate)} tone="red" /></div>}
          {T && kind === 'daily' && <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-6">
            <Kpi label={t('rep.loginCompliance')} value={pct(T.loginCompliance)} /><Kpi label={t('kpi.completion')} value={pct(T.visitCompletionRate)} tone="green" /><Kpi label={t('kpi.missedVisits')} value={fmtNum(T.missedVisits)} tone="red" />
            <Kpi label={t('kpi.stock')} value={fmtNum(T.stockRecords)} /><Kpi label={t('kpi.oos')} value={fmtNum(T.oosRecords)} tone="amber" /><Kpi label={t('kpi.pendingSync')} value={fmtNum(T.pendingSyncOnDevices)} /></div>}
          <DataTable columns={columns[kind]} rows={data.rows.map((r: any, i: number) => ({ id: r.coordinatorId ?? r.branchId ?? r.skuId ?? r.date ?? String(i), ...r }))} />
        </>
      )}
    </div>
  );
}
