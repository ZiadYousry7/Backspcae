'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useFetch } from '@/components/DataTable';
import { Badge, Card, ErrorBox, Kpi, PageHeader, Button } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

interface Dash {
  date: string; generatedAt: string; totalCoordinators: number; activeCoordinators: number; activeSessions: number; onlineCoordinators: number; offlineCoordinators: number;
  scheduledVisits: number; completedVisits: number; inProgressVisits: number; missedVisits: number; visitCompletionRate: number | null; stockTransactions: number; oosTransactions: number;
  pendingOnDevices: number; quarantined: number; geoViolations: number; suspiciousActivities: number; openAlerts: number;
  trend: { date: string; planned: number; completed: number; stock: number; oos: number }[];
  topOos: { skuCode: string; productNameAr: string; productNameEn: string; n: number }[];
  recentAlerts: { id: string; type: string; severity: string; titleAr: string; titleEn: string; createdAt: string; status: string }[];
}

export default function Dashboard() {
  const { t, n, fmtNum, fmtDate } = useI18n();
  const { data: d, error, reload, loading } = useFetch<Dash>('/dashboard');
  useEffect(() => { const h = setInterval(reload, 60_000); return () => clearInterval(h); }, [reload]);
  return (
    <div>
      <PageHeader title={t('nav.dashboard')} actions={<Button variant="secondary" onClick={reload} busy={loading}>{t('refresh')}</Button>}>
        {d && <p className="text-xs text-slate-500">{t('reports.generated', { at: fmtDate(d.generatedAt) })}</p>}
      </PageHeader>
      <ErrorBox error={error} />
      {d && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
            <Kpi label={t('kpi.activeCoordinators')} value={fmtNum(d.activeCoordinators)} sub={`/ ${fmtNum(d.totalCoordinators)}`} />
            <Kpi label={t('kpi.activeSessions')} value={fmtNum(d.activeSessions)} tone="blue" />
            <Kpi label={t('kpi.online')} value={fmtNum(d.onlineCoordinators)} tone="green" />
            <Kpi label={t('kpi.offline')} value={fmtNum(d.offlineCoordinators)} tone={d.offlineCoordinators ? 'amber' : 'slate'} />
            <Kpi label={t('kpi.scheduledVisits')} value={fmtNum(d.scheduledVisits)} sub={`${t('kpi.inProgress')}: ${fmtNum(d.inProgressVisits)}`} />
            <Kpi label={t('kpi.completion')} value={d.visitCompletionRate === null ? '—' : `${fmtNum(d.visitCompletionRate, 1)}%`} sub={`${fmtNum(d.completedVisits)} ${t('kpi.completedVisits')} · ${fmtNum(d.missedVisits)} ${t('kpi.missedVisits')}`} tone="green" />
            <Kpi label={t('kpi.stock')} value={fmtNum(d.stockTransactions)} />
            <Kpi label={t('kpi.oos')} value={fmtNum(d.oosTransactions)} tone={d.oosTransactions ? 'amber' : 'slate'} />
            <Kpi label={t('kpi.pendingSync')} value={fmtNum(d.pendingOnDevices)} tone={d.pendingOnDevices ? 'amber' : 'slate'} />
            <Kpi label={t('kpi.quarantined')} value={<Link href="/reviews" className="hover:underline">{fmtNum(d.quarantined)}</Link>} tone={d.quarantined ? 'amber' : 'slate'} />
            <Kpi label={t('kpi.geoViolations')} value={fmtNum(d.geoViolations)} tone={d.geoViolations ? 'red' : 'slate'} />
            <Kpi label={t('kpi.suspicious')} value={<Link href="/reviews" className="hover:underline">{fmtNum(d.suspiciousActivities)}</Link>} tone={d.suspiciousActivities ? 'red' : 'slate'} />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-3">
            <Card title={t('dash.trend')} className="xl:col-span-2">
              <div className="h-72" dir="ltr">
                <ResponsiveContainer>
                  <BarChart data={d.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} fontSize={12} />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="planned" name={t('dash.planned')} fill="#cbd5e1" />
                    <Bar dataKey="completed" name={t('dash.completed')} fill="#1f8a5b" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 h-56" dir="ltr">
                <ResponsiveContainer>
                  <LineChart data={d.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} fontSize={12} />
                    <YAxis allowDecimals={false} fontSize={12} tickCount={5} width={40} />
                    <Tooltip /><Legend />
                    <Line dataKey="stock" name={t('kpi.stock')} stroke="#2563eb" />
                    <Line dataKey="oos" name={t('kpi.oos')} stroke="#dc2626" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <div className="space-y-4">
              <Card title={t('dash.topOos')}>
                {!d.topOos.length ? <p className="text-sm text-slate-400">{t('noData')}</p> : (
                  <ul className="space-y-2 text-sm">{d.topOos.map((x) => <li key={x.skuCode} className="flex justify-between gap-2"><span><b>{x.skuCode}</b> · {n(x, 'productName')}</span><span className="num font-semibold text-red-700">{fmtNum(x.n)}</span></li>)}</ul>
                )}
              </Card>
              <Card title={t('dash.recentAlerts')} actions={<Link href="/alerts" className="text-xs text-brand-700 hover:underline">{t('kpi.openAlerts')}: {fmtNum(d.openAlerts)}</Link>}>
                {!d.recentAlerts.length ? <p className="text-sm text-slate-400">{t('noData')}</p> : (
                  <ul className="space-y-2 text-sm">{d.recentAlerts.map((a) => <li key={a.id} className="flex items-start justify-between gap-2"><span><Badge value={a.severity} /> {n(a, 'title')}</span><span className="whitespace-nowrap text-xs text-slate-500">{fmtDate(a.createdAt)}</span></li>)}</ul>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
