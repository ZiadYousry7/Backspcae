'use client';
import { useState } from 'react';
import { DataTable, useFetch } from '@/components/DataTable';
import { TxDetail } from '@/components/TxDetail';
import { Badge, Button, ErrorBox, PageHeader, toast, useReasonPrompt } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

type Tab = 'stock' | 'oos' | 'visits' | 'security' | 'syncRejected';
export default function Reviews() {
  const { t, n, fmtDate, err, risk } = useI18n();
  const { data, error, reload, loading } = useFetch<Record<Tab, any[]>>('/reviews/queue');
  const [tab, setTab] = useState<Tab>('stock');
  const [sel, setSel] = useState<{ kind: 'stock' | 'oos'; id: string } | null>(null);
  const { ask, node } = useReasonPrompt();
  const decide = async (path: string, decision: string, label: string) => {
    const note = await ask(label);
    if (!note) return;
    try { await api.post(path, { decision, note }); toast(t('saved')); reload(); } catch (e) { toast(err(e), 'err'); }
  };
  const reasons = (r: any) => <ul className="text-xs">{(r.riskReasons ?? r.reasons ?? r.integrityIssues ?? []).map((x: any, i: number) => <li key={i}>{risk(x)}</li>)}</ul>;
  const tabs: { k: Tab; label: string }[] = [{ k: 'stock', label: t('nav.stock') }, { k: 'oos', label: t('nav.oos') }, { k: 'visits', label: t('nav.visits') }, { k: 'security', label: t('kpi.suspicious') }, { k: 'syncRejected', label: t('review.syncTab') }];
  const rows = data?.[tab] ?? [];
  const cols: Record<Tab, any[]> = {
    stock: [], oos: [],
    visits: [
      { key: 'a', header: t('visits.actual'), render: (r: any) => fmtDate(r.startedAt) }, { key: 'c', header: t('coordinator'), render: (r: any) => n(r, 'coordinatorName') },
      { key: 'b', header: t('branch'), render: (r: any) => n(r, 'branchName') }, { key: 'd', header: t('distance'), render: (r: any) => Math.round(r.startDistanceM ?? 0) }, { key: 'r', header: t('risk'), render: reasons },
      { key: 'x', header: t('actions'), render: (r: any) => <div className="flex gap-1"><Button size="sm" onClick={() => decide(`/visits/${r.id}/decision`, 'ACCEPT', t('review.accept'))}>{t('review.accept')}</Button><Button size="sm" variant="danger" onClick={() => decide(`/visits/${r.id}/decision`, 'REJECT', t('review.reject'))}>{t('review.reject')}</Button></div> },
    ],
    security: [
      { key: 'a', header: t('time'), render: (r: any) => fmtDate(r.createdAt) }, { key: 'u', header: t('coordinator'), render: (r: any) => n(r, 'userName') }, { key: 'e', header: t('audit.action'), render: (r: any) => r.eventType },
      { key: 'l', header: t('risk'), render: (r: any) => <Badge value={r.level} /> }, { key: 'r', header: t('reason'), render: reasons },
      { key: 'x', header: t('actions'), render: (r: any) => <div className="flex gap-1"><Button size="sm" onClick={() => decide(`/security-events/${r.id}/decision`, 'REVIEWED', t('review.reviewed'))}>{t('review.reviewed')}</Button><Button size="sm" variant="secondary" onClick={() => decide(`/security-events/${r.id}/decision`, 'DISMISSED', t('review.dismiss'))}>{t('review.dismiss')}</Button></div> },
    ],
    syncRejected: [
      { key: 'a', header: t('receivedAt'), render: (r: any) => fmtDate(r.receivedAt) }, { key: 'u', header: t('coordinator'), render: (r: any) => n(r, 'userName') }, { key: 'e', header: t('col.event'), render: (r: any) => r.eventType },
      { key: 's', header: t('status'), render: (r: any) => <Badge value={r.status} /> }, { key: 'c', header: t('reason'), render: (r: any) => <span className="text-xs">{risk(r.code) !== r.code ? risk(r.code) : `${r.code} ${r.message ?? ''}`}</span> }, { key: 'i', header: t('col.integrity'), render: reasons },
    ],
  };
  const txCols = [
    { key: 'a', header: t('eventTime'), render: (r: any) => fmtDate(r.eventAt) }, { key: 'c', header: t('coordinator'), render: (r: any) => n(r, 'coordinatorName') },
    { key: 'b', header: t('branch'), render: (r: any) => n(r, 'branchName') }, { key: 's', header: t('sku'), render: (r: any) => `${r.skuCode} · ${n(r, 'productName')}` },
    { key: 'st', header: t('status'), render: (r: any) => <div className="flex gap-1"><Badge value={r.status} />{r.offline && <Badge value="PENDING" label={t('offline')} />}</div> }, { key: 'r', header: t('risk'), render: reasons },
  ];
  return (
    <div>
      {node}
      <PageHeader title={t('nav.reviews')} actions={<Button variant="secondary" onClick={reload} busy={loading}>{t('refresh')}</Button>} />
      <ErrorBox error={error} />
      <div className="mb-3 flex flex-wrap gap-1 border-b">
        {tabs.map((x) => <button key={x.k} onClick={() => setTab(x.k)} className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === x.k ? 'border-brand-600 font-semibold text-brand-700' : 'border-transparent text-slate-600'}`}>{x.label} <span className="num rounded bg-slate-100 px-1.5 text-xs">{data?.[x.k]?.length ?? 0}</span></button>)}
      </div>
      <DataTable columns={tab === 'stock' || tab === 'oos' ? txCols : cols[tab]} rows={rows} loading={loading} onRowClick={tab === 'stock' || tab === 'oos' ? (r) => setSel({ kind: tab as 'stock' | 'oos', id: r.id }) : undefined} />
      {sel && <TxDetail kind={sel.kind} id={sel.id} onClose={() => setSel(null)} onChanged={reload} />}
    </div>
  );
}
