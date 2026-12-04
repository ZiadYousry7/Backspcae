'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Map, MapMarker } from '@/components/Map';
import { Badge, Button, Card, ErrorBox, Field, Input, PageHeader, Select } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { LK, todayCairo, useLookup } from '@/lib/lookups';

interface Hist { points: { lat: number; lng: number; accuracyM: number; recordedAt: string; insideArea: boolean | null; riskLevel: string | null; isMocked: boolean }[];
  visits: { lat: number; lng: number; branchNameAr: string; branchNameEn: string; startedAt: string; completedAt: string | null }[]; sessions: { startedAt: string; endedAt: string | null; endReason: string | null }[] }

function History() {
  const { t, n, fmtDate, err } = useI18n();
  const params = useSearchParams();
  const coords = useLookup<any>(LK.coordinators);
  const [userId, setUser] = useState(params.get('userId') ?? '');
  const [day, setDay] = useState(params.get('date') || todayCairo());
  const [from, setFrom] = useState('06:00');
  const [to, setTo] = useState('23:59');
  const [data, setData] = useState<Hist | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const load = async () => {
    if (!userId) return;
    setError(null); setPlaying(false);
    try {
      const f = new Date(`${day}T${from}:00+02:00`), tt = new Date(`${day}T${to}:59+02:00`);
      const d = await api.get<Hist>(`/tracking/history${qs({ userId, from: f.toISOString(), to: tt.toISOString() })}`);
      setData(d); setIdx(d.points.length ? d.points.length - 1 : 0);
    } catch (e) { setError(e); setData(null); }
  };
  useEffect(() => { if (params.get('userId')) void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(() => {
    if (!playing || !data) return;
    const h = setInterval(() => setIdx((i) => { if (i >= data.points.length - 1) { setPlaying(false); return i; } return i + 1; }), 250);
    return () => clearInterval(h);
  }, [playing, data]);
  const pts = data?.points ?? [];
  const cur = pts[idx];
  const markers: MapMarker[] = useMemo(() => {
    const m: MapMarker[] = (data?.visits ?? []).filter((v) => v.lat).map((v, i) => ({ id: `v${i}`, lat: v.lat, lng: v.lng, color: '#7c3aed', radius: 7, label: n(v, 'branchName'), lines: [[t('visits.actual'), `${fmtDate(v.startedAt)} → ${v.completedAt ? fmtDate(v.completedAt) : '…'}`]] }));
    pts.forEach((p, i) => { if (p.insideArea === false || p.isMocked) m.push({ id: `w${i}`, lat: p.lat, lng: p.lng, color: '#dc2626', radius: 4, label: p.isMocked ? 'MOCK' : t('kpi.geoViolations'), lines: [[t('time'), fmtDate(p.recordedAt)]] }); });
    if (cur) m.push({ id: 'cur', lat: cur.lat, lng: cur.lng, color: '#2563eb', radius: 10, label: fmtDate(cur.recordedAt), lines: [[t('accuracy'), String(Math.round(cur.accuracyM ?? 0))]] });
    return m;
  }, [data, cur, pts, n, t, fmtDate]);
  return (
    <div>
      <PageHeader title={t('nav.history')}><p className="text-xs text-slate-500">{t('history.note')}</p></PageHeader>
      <Card>
        <div className="grid items-end gap-3 md:grid-cols-5">
          <Field label={t('coordinator')}><Select value={userId} onChange={(e) => setUser(e.target.value)} placeholder="—" options={coords.map((c) => ({ value: c.id, label: `${n(c, 'fullName')} (${c.employeeId})` }))} /></Field>
          <Field label={t('date')}><Input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></Field>
          <Field label={t('from')}><Input type="time" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label={t('to')}><Input type="time" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Button onClick={load} disabled={!userId}>{t('history.load')}</Button>
        </div>
      </Card>
      <div className="mt-4"><ErrorBox error={error ? { message: err(error) } : null} /></div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_320px]">
        <Map lines={[{ points: pts.slice(0, idx + 1).map((p) => [p.lat, p.lng]) }, { points: pts.slice(idx).map((p) => [p.lat, p.lng]), color: '#94a3b8', dashed: true }]} markers={markers} fitKey={data ? `${userId}-${day}-${pts.length}` : undefined} height={600} />
        <Card title={t('history.points', { n: pts.length })}>
          {pts.length > 0 && (
            <div className="space-y-3">
              <input type="range" min={0} max={pts.length - 1} value={idx} onChange={(e) => setIdx(Number(e.target.value))} className="w-full" aria-label="timeline" dir="ltr" />
              <div className="flex items-center justify-between text-sm"><span className="num">{cur && fmtDate(cur.recordedAt)}</span>
                <Button size="sm" onClick={() => { if (idx >= pts.length - 1) setIdx(0); setPlaying(!playing); }}>{playing ? t('history.pause') : t('history.play')}</Button></div>
              {cur && <div className="text-xs text-slate-600">{t('accuracy')}: {Math.round(cur.accuracyM ?? 0)} · {cur.insideArea === false ? <Badge value="REJECTED" label={t('kpi.geoViolations')} /> : <Badge value="ACTIVE" label="✓" />} {cur.riskLevel && cur.riskLevel !== 'NORMAL' && <Badge value={cur.riskLevel} />}</div>}
            </div>
          )}
          <h3 className="mt-4 mb-1 text-xs font-semibold text-slate-500">{t('nav.sessions')}</h3>
          <ul className="space-y-1 text-xs">{(data?.sessions ?? []).map((s, i) => <li key={i}>{fmtDate(s.startedAt)} → {s.endedAt ? fmtDate(s.endedAt) : '…'} {s.endReason && `(${s.endReason})`}</li>)}</ul>
          <h3 className="mt-3 mb-1 text-xs font-semibold text-slate-500">{t('nav.visits')}</h3>
          <ul className="space-y-1 text-xs">{(data?.visits ?? []).map((v, i) => <li key={i}>{n(v, 'branchName')}: {fmtDate(v.startedAt)}</li>)}</ul>
        </Card>
      </div>
    </div>
  );
}
export default function Page() { return <Suspense><History /></Suspense>; }
