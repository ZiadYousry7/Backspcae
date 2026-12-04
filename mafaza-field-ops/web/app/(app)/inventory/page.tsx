'use client';
import { useState } from 'react';
import { DataTable, useFetch } from '@/components/DataTable';
import { Badge, Card, ErrorBox, Field, PageHeader, Select } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import { LK, useLookup, useUnitName } from '@/lib/lookups';

export default function Inventory() {
  const { t, n, fmtDate, fmtNum } = useI18n();
  const unitName = useUnitName();
  const branches = useLookup<any>(LK.branches), skus = useLookup<any>(LK.skus);
  const [branchId, setBranch] = useState('');
  const [skuId, setSku] = useState('');
  const b = useFetch<any[]>(branchId ? `/inventory/branches/${branchId}` : null, [branchId]);
  const s = useFetch<any[]>(skuId ? `/inventory/skus/${skuId}` : null, [skuId]);
  const status = (r: any) => <Badge value={r.currentStatus} />;
  return (
    <div>
      <PageHeader title={t('nav.inventory')}><p className="text-xs text-slate-500">Latest accepted record per SKU; supervisor corrections applied; invalidated records excluded.</p></PageHeader>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title={t('branch')}>
          <Field label={t('branch')}><Select value={branchId} onChange={(e) => setBranch(e.target.value)} placeholder="—" options={branches.map((x) => ({ value: x.id, label: `${x.code} · ${n(x)}` }))} /></Field>
          <div className="mt-3"><ErrorBox error={b.error} />
            {branchId && <DataTable rows={b.data ?? []} loading={b.loading} columns={[
              { key: 's', header: t('sku'), render: (r: any) => <span>{r.skuCode}<br /><span className="text-xs text-slate-500">{n(r, 'productName')}</span></span> },
              { key: 'q', header: t('quantity'), render: (r: any) => r.quantity === null ? '—' : <span className="num">{fmtNum(r.quantity, 3)} {unitName(r.unitCode)}</span> },
              { key: 'st', header: t('status'), render: status },
              { key: 'at', header: t('lastSeen'), render: (r: any) => <span className="text-xs">{fmtDate(r.stockAt && r.oosAt ? (r.stockAt > r.oosAt ? r.stockAt : r.oosAt) : r.stockAt ?? r.oosAt)}</span> },
            ]} />}</div>
        </Card>
        <Card title={t('sku')}>
          <Field label={t('sku')}><Select value={skuId} onChange={(e) => setSku(e.target.value)} placeholder="—" options={skus.map((x) => ({ value: x.id, label: `${x.skuCode} · ${n(x)}` }))} /></Field>
          <div className="mt-3"><ErrorBox error={s.error} />
            {skuId && <DataTable rows={s.data ?? []} loading={s.loading} columns={[
              { key: 'b', header: t('branch'), render: (r: any) => <span>{n(r, 'branchName')}<br /><span className="text-xs text-slate-500">{n(r, 'areaName')}</span></span> },
              { key: 'q', header: t('quantity'), render: (r: any) => r.quantity === null ? '—' : <span className="num">{fmtNum(r.quantity, 3)}</span> },
              { key: 'st', header: t('status'), render: status },
            ]} />}</div>
        </Card>
      </div>
    </div>
  );
}
