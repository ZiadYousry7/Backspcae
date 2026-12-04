'use client';
import { DataTable, Pager, usePaged } from '@/components/DataTable';
import { Badge, Button, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

export default function Notifications() {
  const { t, n, fmtDate } = useI18n();
  const p = usePaged<any>('/notifications');
  return (
    <div>
      <PageHeader title={t('nav.notifications')} actions={<Button variant="secondary" onClick={() => api.post('/notifications/read-all').then(p.reload)}>{t('notif.markAll')}</Button>} />
      <DataTable rows={p.rows} loading={p.loading} onRowClick={(r) => !r.readAt && api.post(`/notifications/${r.id}/read`).then(p.reload)} columns={[
        { key: 'c', header: t('time'), render: (r: any) => <span className={r.readAt ? '' : 'font-semibold'}>{fmtDate(r.createdAt)}</span> },
        { key: 's', header: t('risk'), render: (r: any) => <Badge value={r.severity} /> },
        { key: 't', header: t('details'), render: (r: any) => <span className={r.readAt ? 'text-slate-600' : 'font-semibold'}>{n(r, 'title')}{r.body && <><br /><span className="text-xs font-normal text-slate-500">{r.body}</span></>}</span> },
      ]} />
      <Pager meta={p.meta} onPage={p.setPage} />
    </div>
  );
}
