'use client';
import Link from 'next/link';
import { DataTable, Pager, usePaged } from '@/components/DataTable';
import { Badge, Card, Input, PageHeader, Select } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import { LK, todayCairo, useLookup } from '@/lib/lookups';

export default function Sessions() {
  const { t, n, fmtDate } = useI18n();
  const coords = useLookup<any>(LK.coordinators);
  const p = usePaged<any>('/sessions', { date: todayCairo() });
  const f = p.filters as Record<string, string>;
  return (
    <div>
      <PageHeader title={t('nav.sessions')} />
      <Card className="mb-3"><div className="grid gap-2 md:grid-cols-4">
        <Input type="date" value={f.date ?? ''} onChange={(e) => p.setFilter('date', e.target.value)} />
        <Select value={f.coordinatorId ?? ''} onChange={(e) => p.setFilter('coordinatorId', e.target.value)} placeholder={`${t('coordinator')}: ${t('all')}`} options={coords.map((c) => ({ value: c.id, label: n(c, 'fullName') }))} />
        <Select value={f.status ?? ''} onChange={(e) => p.setFilter('status', e.target.value)} placeholder={`${t('status')}: ${t('all')}`} options={['ACTIVE', 'ENDED', 'EXPIRED', 'REVOKED'].map((s) => ({ value: s, label: t(`st.${s}`) }))} />
      </div></Card>
      <p.ErrorView />
      <DataTable rows={p.rows} loading={p.loading} columns={[
        { key: 'c', header: t('coordinator'), render: (r: any) => <span>{n(r, 'coordinatorName')}<br /><span className="text-xs text-slate-500">{r.employeeId} · {n(r, 'areaName')}</span></span> },
        { key: 's', header: t('from'), render: (r: any) => fmtDate(r.startedAt) },
        { key: 'e', header: t('to'), render: (r: any) => r.endedAt ? `${fmtDate(r.endedAt)} (${r.endReason ?? ''})` : `≤ ${fmtDate(r.expiresAt)}` },
        { key: 'st', header: t('status'), render: (r: any) => <Badge value={r.status} /> },
        { key: 'l', header: t('live.lastUpdate'), render: (r: any) => fmtDate(r.lastLocationAt) },
        { key: 'p', header: t('history.points', { n: '' }), render: (r: any) => <span className="num">{r.locationPoints}</span> },
        { key: 'sy', header: t('live.pending'), render: (r: any) => <span className="num">{r.pendingSyncCount ?? 0}</span> },
        { key: 'r', header: t('risk'), render: (r: any) => <Badge value={r.riskLevel} /> },
        { key: 'h', header: '', render: (r: any) => <Link className="text-xs text-brand-700 hover:underline" href={`/history?userId=${r.userId}&date=${f.date ?? ''}`}>{t('nav.history')}</Link> },
      ]} />
      <Pager meta={p.meta} onPage={p.setPage} />
    </div>
  );
}
