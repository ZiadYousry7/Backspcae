'use client';
import { DataTable, Pager, usePaged } from '@/components/DataTable';
import { Badge, Button, Card, Input, PageHeader, Select, toast, useReasonPrompt } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

export default function Devices() {
  const { t, n, fmtDate, err } = useI18n();
  const p = usePaged<any>('/devices');
  const ap = usePaged<any>('/approvals', { status: 'PENDING' }, 10);
  const f = p.filters as Record<string, string>;
  const reason = useReasonPrompt();
  const act = async (id: string, a: 'authorize' | 'revoke' | 'reject') => {
    const note = await reason.ask(t(`devices.${a}`), a === 'authorize' ? 0 : 3);
    if (note === null) return;
    api.post(`/devices/${id}/${a}`, { note: note || undefined }).then(() => { toast(t('saved')); p.reload(); ap.reload(); }).catch((e) => toast(err(e), 'err'));
  };
  const devActions = (r: any) => <div className="flex gap-1">
    {r.status !== 'AUTHORIZED' && <Button size="sm" onClick={() => act(r.id, 'authorize')}>{t('devices.authorize')}</Button>}
    {r.status === 'AUTHORIZED' && <Button size="sm" variant="danger" onClick={() => act(r.id, 'revoke')}>{t('devices.revoke')}</Button>}
    {r.status === 'PENDING' && <Button size="sm" variant="secondary" onClick={() => act(r.id, 'reject')}>{t('devices.reject')}</Button>}
  </div>;
  return (
    <div>
      {reason.node}
      <PageHeader title={t('nav.devices')}><p className="text-xs text-slate-500">{t('devices.note')}</p></PageHeader>
      <Card className="mb-4" title={`${t('devices.pending')} (${ap.meta?.total ?? 0})`}>
        <ap.ErrorView />
        <DataTable rows={ap.rows} loading={ap.loading} empty={t('noData')} columns={[
          { key: 'c', header: t('time'), render: (r: any) => <span className="text-xs">{fmtDate(r.created_at)}</span> },
          { key: 'u', header: t('coordinator'), render: (r: any) => <span>{n(r, 'fullName')}<br /><span className="text-xs text-slate-500">{r.username} · {r.employeeId}</span></span> },
          { key: 't', header: t('details'), render: (r: any) => <span className="text-xs">{r.type}{r.payload?.model ? ` · ${r.payload.model} (${r.payload.platform ?? ''})` : ''}</span> },
          { key: 'a', header: t('actions'), render: (r: any) => r.entity_type === 'device' ? devActions({ id: r.entity_id, status: 'PENDING' }) : <span className="text-xs text-slate-500">{t('nav.visits')}</span> },
        ]} />
        <Pager meta={ap.meta} onPage={ap.setPage} />
      </Card>
      <Card className="mb-3"><div className="grid gap-2 md:grid-cols-3">
        <Input placeholder={t('search')} value={f.search ?? ''} onChange={(e) => p.setFilter('search', e.target.value)} />
        <Select value={f.status ?? ''} onChange={(e) => p.setFilter('status', e.target.value)} placeholder={`${t('status')}: ${t('all')}`} options={['PENDING', 'AUTHORIZED', 'REVOKED', 'REJECTED'].map((x) => ({ value: x, label: t(`st.${x}`) }))} />
      </div></Card>
      <p.ErrorView />
      <DataTable rows={p.rows} loading={p.loading} columns={[
        { key: 'u', header: t('coordinator'), render: (r: any) => <span>{n(r, 'fullName')}<br /><span className="text-xs text-slate-500">{r.username} · {r.employeeId}</span></span> },
        { key: 'd', header: t('device'), render: (r: any) => <span>{r.model} <span className="text-xs text-slate-500">{r.platform} {r.osVersion} · v{r.appVersion}</span><br /><span className="num text-[11px] text-slate-400">{r.deviceUid}</span></span> },
        { key: 'at', header: t('col.attestation'), render: (r: any) => <Badge value={r.attestationStatus === 'PASS' ? 'VERIFIED' : r.attestationStatus === 'FAIL' ? 'CRITICAL' : 'INFO'} label={t(`att.${r.attestationStatus}`)} /> },
        { key: 'l', header: t('lastSeen'), render: (r: any) => <span className="text-xs">{fmtDate(r.lastSeenAt)}</span> },
        { key: 's', header: t('status'), render: (r: any) => <span><Badge value={r.status} />{r.revokeReason && <><br /><span className="text-[11px] text-slate-500">{r.revokeReason}</span></>}</span> },
        { key: 'a', header: t('actions'), render: devActions },
      ]} />
      <Pager meta={p.meta} onPage={p.setPage} />
    </div>
  );
}
