'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useFetch } from '@/components/DataTable';
import { Map, MapMarker } from '@/components/Map';
import { Badge, Button, Card, ErrorBox, PageHeader, Select } from '@/components/ui';
import { qs } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { LK, useLookup } from '@/lib/lookups';

interface LiveRow {
  id: string; employeeId: string; fullNameAr: string; fullNameEn: string; areaId: string; areaNameAr: string; areaNameEn: string; supervisorNameAr: string;
  lat: number | null; lng: number | null; accuracyM: number | null; lastUpdateAt: string | null; insideArea: boolean | null; riskLevel: string | null; batteryLevel: number | null;
  currentBranchNameAr: string | null; currentBranchNameEn: string | null; workStatus: string; trackingStatus: string; isStale: boolean; minutesSinceUpdate: number | null;
  pendingSyncCount: number | null; appState: string | null; sessionStartedAt: string | null;
}
const COLOR: Record<string, string> = { IN_VISIT: '#2563eb', ACTIVE: '#16a34a', STALE: '#f59e0b', OFF: '#94a3b8' };

export default function LivePage() {
  const { t, n, fmtDate, fmtNum } = useI18n();
  const [areaId, setArea] = useState('');
  const [status, setStatus] = useState('');
  const [focus, setFocus] = useState<{ lat: number; lng: number } | null>(null);
  const areas = useLookup<any>(LK.areas);
  const { data, error, reload, loading } = useFetch<{ staleAfterMinutes: number; generatedAt: string; coordinators: LiveRow[] }>(`/tracking/live${qs({ areaId })}`, [areaId]);
  useEffect(() => { const h = setInterval(reload, 30_000); return () => clearInterval(h); }, [reload]);
  const rows = useMemo(() => (data?.coordinators ?? []).filter((r) => !status || r.workStatus === status || r.trackingStatus === status), [data, status]);
  const markers: MapMarker[] = rows.filter((r) => r.lat !== null && r.lng !== null).map((r) => ({
    id: r.id, lat: r.lat!, lng: r.lng!, color: r.isStale ? COLOR.STALE : COLOR[r.workStatus] ?? COLOR.OFF, ring: r.insideArea === false ? '#dc2626' : '#fff', radius: 9,
    label: n(r, 'fullName'),
    lines: [
      [t('employeeId'), r.employeeId], [t('area'), n(r, 'areaName')], [t('status'), t(`st.${r.workStatus}`)],
      [t('branch'), n(r, 'currentBranchName') || '—'], [t('live.lastUpdate'), fmtDate(r.lastUpdateAt)], [t('accuracy'), r.accuracyM ? String(Math.round(r.accuracyM)) : '—'],
      [t('live.battery'), r.batteryLevel !== null ? `${r.batteryLevel}%` : '—'], [t('live.pending'), String(r.pendingSyncCount ?? 0)],
    ],
  }));
  const shapes = areas.filter((a) => !areaId || a.id === areaId).map((a) => ({ geojson: a.boundary, label: n(a), color: '#1f8a5b', dashed: true }));
  return (
    <div>
      <PageHeader title={t('nav.live')} actions={<>
        <Select value={areaId} onChange={(e) => setArea(e.target.value)} placeholder={`${t('area')}: ${t('all')}`} options={areas.map((a) => ({ value: a.id, label: n(a) }))} />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder={`${t('status')}: ${t('all')}`} options={['IN_VISIT', 'ACTIVE', 'STALE', 'NO_DATA', 'OFF'].map((s) => ({ value: s, label: t(`st.${s}`) }))} />
        <Button variant="secondary" onClick={reload} busy={loading}>{t('refresh')}</Button>
      </>}>
        {data && <p className="text-xs text-slate-500">{fmtDate(data.generatedAt)} · {t('live.stale', { m: data.staleAfterMinutes })}</p>}
      </PageHeader>
      <ErrorBox error={error} />
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <Map markers={markers} shapes={shapes} fitKey={`${areaId}-${markers.length > 0}`} focus={focus} height={640} />
        <Card title={`${t('coordinators')} (${fmtNum(rows.length)})`}>
          <ul className="-m-2 max-h-[580px] divide-y overflow-y-auto">
            {rows.map((r) => (
              <li key={r.id} className="flex cursor-pointer items-start justify-between gap-2 p-2 hover:bg-slate-50" onClick={() => r.lat !== null && setFocus({ lat: r.lat!, lng: r.lng! })}>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{n(r, 'fullName')}</div>
                  <div className="truncate text-xs text-slate-500">{n(r, 'areaName')}{r.currentBranchNameAr ? ` · ${n(r, 'currentBranchName')}` : ''}</div>
                  <div className="text-xs text-slate-500">{r.lastUpdateAt ? fmtDate(r.lastUpdateAt) : t('st.NO_DATA')}{r.insideArea === false && <span className="ms-1 text-red-600">⚠ {t('kpi.geoViolations')}</span>}</div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge value={r.isStale ? 'STALE' : r.workStatus} />
                  {r.riskLevel && r.riskLevel !== 'NORMAL' && <Badge value={r.riskLevel} />}
                  <Link href={`/history?userId=${r.id}`} className="text-xs text-brand-700 hover:underline" onClick={(e) => e.stopPropagation()}>{t('nav.history')}</Link>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
