'use client';
import { DataTable, Pager, usePaged } from '@/components/DataTable';
import { Badge, Button, Card, PageHeader, Select, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';

export default function Alerts() {
  const { t, n, fmtDate, err } = useI18n();
  const { can } = useAuth();
  const p = usePaged<any>('/alerts', { status: 'OPEN' });
  const f = p.filters as Record<string, string>;
  const act = (id: string, a: string) => api.post(`/alerts/${id}/${a}`).then(() => { toast(t('saved')); p.reload(); }).catch((e) => toast(err(e), 'err'));
  return (
    <div>
      <PageHeader title={t('nav.alerts')} actions={<Button variant="secondary" onClick={p.reload}>{t('refresh')}</Button>} />
      <Card className="mb-3"><div className="grid gap-2 md:grid-cols-4">
        <Select value={f.status ?? ''} onChange={(e) => p.setFilter('status', e.target.value)} placeholder={`${t('status')}: ${t('all')}`} options={['OPEN', 'ACKNOWLEDGED', 'RESOLVED'].map((s) => ({ value: s, label: t(`st.${s}`) }))} />
        <Select value={f.severity ?? ''} onChange={(e) => p.setFilter('severity', e.target.value)} placeholder={`${t('risk')}: ${t('all')}`} options={['INFO', 'WARNING', 'HIGH', 'CRITICAL'].map((s) => ({ value: s, label: t(`st.${s}`) }))} />
        <Select value={f.type ?? ''} onChange={(e) => p.setFilter('type', e.target.value)} placeholder={`${t('rep.type')}: ${t('all')}`} options={['AREA_VIOLATION', 'SUSPICIOUS_GPS', 'MISSED_VISIT', 'LONG_OFFLINE', 'PENDING_SYNC', 'OOS_SUBMITTED', 'UNUSUAL_STOCK', 'DEVICE_CHANGE_REQUEST', 'QUARANTINED_EVENT', 'LOGIN_FAILED'].map((s) => ({ value: s, label: s }))} />
      </div></Card>
      <p.ErrorView />
      <DataTable rows={p.rows} loading={p.loading} columns={[
        { key: 'c', header: t('time'), render: (r: any) => <span className="whitespace-nowrap">{fmtDate(r.createdAt)}</span> },
        { key: 's', header: t('risk'), render: (r: any) => <Badge value={r.severity} /> },
        { key: 't', header: t('rep.type'), render: (r: any) => <span className="text-xs">{r.type}</span> },
        { key: 'ti', header: t('details'), render: (r: any) => <span>{n(r, 'title')}{r.message && <><br /><span className="text-xs text-slate-500">{r.message}</span></>}</span> },
        { key: 'u', header: t('coordinator'), render: (r: any) => n(r, 'subjectName') || '—' },
        { key: 'st', header: t('status'), render: (r: any) => <Badge value={r.status} /> },
        { key: 'a', header: t('actions'), render: (r: any) => can('alerts.manage') && r.status !== 'RESOLVED' && <div className="flex gap-1">
          {r.status === 'OPEN' && <Button size="sm" variant="secondary" onClick={() => act(r.id, 'acknowledge')}>{t('alerts.ack')}</Button>}
          <Button size="sm" onClick={() => act(r.id, 'resolve')}>{t('alerts.resolve')}</Button></div> },
      ]} />
      <Pager meta={p.meta} onPage={p.setPage} />
    </div>
  );
}
