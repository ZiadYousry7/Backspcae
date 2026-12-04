'use client';
import { useState } from 'react';
import { DataTable, Pager, usePaged } from './DataTable';
import { TxDetail } from './TxDetail';
import { Badge, Button, Card, Input, PageHeader, Select, toast } from './ui';
import { download, qs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { addDays, LK, todayCairo, useLookup, useUnitName } from '@/lib/lookups';

export function TxList({ kind }: { kind: 'stock' | 'oos' }) {
  const { t, n, fmtDate, fmtNum, err } = useI18n();
  const unitName = useUnitName();
  const { can } = useAuth();
  const [sel, setSel] = useState<string | null>(null);
  const today = todayCairo();
  const p = usePaged<any>(`/transactions/${kind}`, { from: `${addDays(today, -6)}T00:00:00+02:00`, to: `${today}T23:59:59+02:00` });
  const areas = useLookup<any>(LK.areas), coords = useLookup<any>(LK.coordinators), branches = useLookup<any>(LK.branches), cats = useLookup<any>(LK.categories);
  const f = p.filters as Record<string, string>;
  const exp = (fmt: string) => download(`/transactions/${kind}${qs({ ...f, format: fmt })}`, `mafaza-${kind}.${fmt}`).catch((e) => toast(err(e), 'err'));
  const cols = [
    { key: 'eventAt', header: t('eventTime'), render: (r: any) => <span className="whitespace-nowrap">{fmtDate(r.eventAt)}</span> },
    { key: 'coord', header: t('coordinator'), render: (r: any) => n(r, 'coordinatorName') },
    { key: 'branch', header: t('branch'), render: (r: any) => <span>{n(r, 'branchName')}<br /><span className="text-xs text-slate-500">{n(r, 'areaName')}</span></span> },
    { key: 'sku', header: t('sku'), render: (r: any) => <span>{r.skuCode}<br /><span className="text-xs text-slate-500">{n(r, 'productName')}</span></span> },
    ...(kind === 'stock'
      ? [{ key: 'q', header: t('quantity'), render: (r: any) => <span className="num">{fmtNum(r.quantity, 3)} {unitName(r.unitCode)}{r.correctedQuantity !== null && <span className="ms-1 text-amber-700">→ {fmtNum(r.correctedQuantity, 3)}</span>}</span> }]
      : [{ key: 'reason', header: t('oosReason'), render: (r: any) => <span>{t(`st.${r.reason}`)}<br /><span className="text-xs text-slate-500">{t(`st.${r.oosType}`)}</span></span> }]),
    { key: 'status', header: t('status'), render: (r: any) => <div className="flex flex-wrap gap-1"><Badge value={r.status} />{r.offline && <Badge value="PENDING" label={t('offline')} />}{r.flagged && <Badge value="WARNING" label={t('flagged')} />}{r.riskLevel && r.riskLevel !== 'NORMAL' && <Badge value={r.riskLevel} />}</div> },
  ];
  return (
    <div>
      <PageHeader title={kind === 'stock' ? t('nav.stock') : t('nav.oos')} actions={can('reports.export') && <>
        <Button variant="secondary" onClick={() => exp('xlsx')}>{t('exportXlsx')}</Button><Button variant="secondary" onClick={() => exp('csv')}>{t('exportCsv')}</Button><Button variant="secondary" onClick={() => exp('pdf')}>{t('exportPdf')}</Button>
      </>} />
      <Card className="mb-3">
        <div className="grid gap-2 md:grid-cols-4 xl:grid-cols-8">
          <Input type="date" value={(f.from ?? '').slice(0, 10)} onChange={(e) => p.setFilter('from', e.target.value ? `${e.target.value}T00:00:00+02:00` : '')} aria-label={t('from')} />
          <Input type="date" value={(f.to ?? '').slice(0, 10)} onChange={(e) => p.setFilter('to', e.target.value ? `${e.target.value}T23:59:59+02:00` : '')} aria-label={t('to')} />
          <Select value={f.areaId ?? ''} onChange={(e) => p.setFilter('areaId', e.target.value)} placeholder={`${t('area')}: ${t('all')}`} options={areas.map((a) => ({ value: a.id, label: n(a) }))} />
          <Select value={f.coordinatorId ?? ''} onChange={(e) => p.setFilter('coordinatorId', e.target.value)} placeholder={`${t('coordinator')}: ${t('all')}`} options={coords.map((c) => ({ value: c.id, label: n(c, 'fullName') }))} />
          <Select value={f.branchId ?? ''} onChange={(e) => p.setFilter('branchId', e.target.value)} placeholder={`${t('branch')}: ${t('all')}`} options={branches.map((b) => ({ value: b.id, label: n(b) }))} />
          <Select value={f.categoryId ?? ''} onChange={(e) => p.setFilter('categoryId', e.target.value)} placeholder={`${t('category')}: ${t('all')}`} options={cats.map((c) => ({ value: c.id, label: n(c) }))} />
          <Select value={f.status ?? ''} onChange={(e) => p.setFilter('status', e.target.value)} placeholder={`${t('status')}: ${t('all')}`} options={['ACCEPTED', 'REQUIRES_REVIEW', 'REJECTED'].map((s) => ({ value: s, label: t(`st.${s}`) }))} />
          <Input placeholder={t('search')} value={f.search ?? ''} onChange={(e) => p.setFilter('search', e.target.value)} />
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-1"><input type="checkbox" checked={f.flagged === 'true'} onChange={(e) => p.setFilter('flagged', e.target.checked ? 'true' : '')} /> {t('flagged')}</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={f.offline === 'true'} onChange={(e) => p.setFilter('offline', e.target.checked ? 'true' : '')} /> {t('offline')}</label>
          {kind === 'oos' && <Select className="!w-auto" value={f.reason ?? ''} onChange={(e) => p.setFilter('reason', e.target.value)} placeholder={`${t('oosReason')}: ${t('all')}`} options={['NOT_AVAILABLE', 'EMPTY_SHELF', 'WAREHOUSE_SHORTAGE', 'DELIVERY_DELAY', 'PRODUCT_DISCONTINUED', 'NOT_LISTED', 'OTHER'].map((s) => ({ value: s, label: t(`st.${s}`) }))} />}
        </div>
      </Card>
      <p.ErrorView />
      <DataTable columns={cols} rows={p.rows} loading={p.loading} onRowClick={(r) => setSel(r.id)} />
      <Pager meta={p.meta} onPage={p.setPage} />
      {sel && <TxDetail kind={kind} id={sel} onClose={() => setSel(null)} onChanged={p.reload} />}
    </div>
  );
}
