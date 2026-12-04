'use client';
import { useState } from 'react';
import { DataTable, Pager, useFetch, usePaged } from '@/components/DataTable';
import { Badge, Card, Input, Modal, PageHeader, Select } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

export default function Audit() {
  const { t, fmtDate, tOr } = useI18n();
  const p = usePaged<any>('/audit', {}, 50);
  const f = p.filters as Record<string, string>;
  const { data: actions } = useFetch<string[]>('/audit/actions');
  const [row, setRow] = useState<any | null>(null);
  const day = (d: string, end: boolean) => (d ? new Date(`${d}T${end ? '23:59:59' : '00:00:00'}+02:00`).toISOString() : '');
  return (
    <div>
      <PageHeader title={t('nav.audit')}><p className="text-xs text-slate-500">{t('audit.note')}</p></PageHeader>
      <Card className="mb-3"><div className="grid gap-2 md:grid-cols-6">
        <Input placeholder={t('search')} value={f.search ?? ''} onChange={(e) => p.setFilter('search', e.target.value)} />
        <Select value={f.action ?? ''} onChange={(e) => p.setFilter('action', e.target.value)} placeholder={`${t('audit.action')}: ${t('all')}`} options={(actions ?? []).map((a) => ({ value: a, label: tOr(`act.${a}`, a) }))} />
        <Input placeholder={t('audit.entity')} value={f.entityType ?? ''} onChange={(e) => p.setFilter('entityType', e.target.value)} />
        <Select value={f.result ?? ''} onChange={(e) => p.setFilter('result', e.target.value)} placeholder={`${t('status')}: ${t('all')}`} options={['SUCCESS', 'FAILURE', 'DENIED'].map((x) => ({ value: x, label: t(`res.${x}`) }))} />
        <Input type="date" onChange={(e) => p.setFilter('from', day(e.target.value, false))} /><Input type="date" onChange={(e) => p.setFilter('to', day(e.target.value, true))} />
      </div></Card>
      <p.ErrorView />
      <DataTable rows={p.rows} loading={p.loading} onRowClick={setRow} columns={[
        { key: 'c', header: t('time'), render: (r: any) => <span className="whitespace-nowrap text-xs">{fmtDate(r.createdAt)}</span> },
        { key: 'u', header: t('audit.actor'), render: (r: any) => <span>{r.actorName ?? '—'}<br /><span className="text-xs text-slate-500">{r.actorUsername}</span></span> },
        { key: 'a', header: t('audit.action'), render: (r: any) => <span className="text-xs font-medium">{tOr(`act.${r.action}`, r.action)}</span> },
        { key: 'e', header: t('audit.entity'), render: (r: any) => <span className="text-xs">{tOr(`ent.${r.entityType}`, r.entityType)}<br /><span className="num text-[10px] text-slate-400">{r.entityId}</span></span> },
        { key: 'r', header: t('status'), render: (r: any) => <Badge value={r.result === 'SUCCESS' ? 'ACCEPTED' : 'REJECTED'} label={t(`res.${r.result}`)} /> },
        { key: 'ip', header: t('audit.ip'), render: (r: any) => <span className="num text-xs">{r.ip ?? '—'}</span> },
        { key: 'rs', header: t('reason'), render: (r: any) => <span className="text-xs">{r.reason ?? ''}</span> },
      ]} />
      <Pager meta={p.meta} onPage={p.setPage} />
      {row && <Modal open wide title={`${tOr(`act.${row.action}`, row.action)} · ${fmtDate(row.createdAt)}`} onClose={() => setRow(null)}>
        <p className="mb-2 text-sm">{row.actorName} ({row.actorUsername}) · {tOr(`ent.${row.entityType}`, row.entityType)} <span className="num text-xs">{row.entityId}</span> · {row.ip} {row.deviceId ? `· ${t('ent.device')} ${row.deviceId}` : ''}</p>
        {row.reason && <p className="mb-2 text-sm"><b>{t('reason')}:</b> {row.reason}</p>}
        <div className="grid gap-3 md:grid-cols-2">
          <div><h4 className="mb-1 text-xs font-semibold text-slate-600">{t('audit.previous')}</h4><pre dir="ltr" className="max-h-96 overflow-auto rounded bg-slate-50 p-2 text-[11px]">{JSON.stringify(row.previousState, null, 2) ?? '—'}</pre></div>
          <div><h4 className="mb-1 text-xs font-semibold text-slate-600">{t('audit.new')}</h4><pre dir="ltr" className="max-h-96 overflow-auto rounded bg-slate-50 p-2 text-[11px]">{JSON.stringify(row.newState, null, 2) ?? '—'}</pre></div>
        </div>
      </Modal>}
    </div>
  );
}
