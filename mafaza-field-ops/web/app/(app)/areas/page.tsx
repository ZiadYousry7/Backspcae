'use client';
import { useState } from 'react';
import { DataTable, Pager, useFetch, usePaged } from '@/components/DataTable';
import { Map } from '@/components/Map';
import { Badge, Button, Card, ErrorBox, Field, Input, Kpi, Modal, PageHeader, Select, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { invalidateLookups } from '@/lib/lookups';

const COLORS = ['#2563eb', '#16a34a', '#d97706', '#9333ea', '#dc2626', '#0891b2', '#4f46e5'];

export default function Areas() {
  const { t, n, fmtNum } = useI18n();
  const { can } = useAuth();
  const p = usePaged<any>('/areas', {}, 100);
  const [edit, setEdit] = useState<any | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title={t('nav.areas')} actions={can('areas.manage') && <Button onClick={() => setEdit({ boundaryType: 'POLYGON', status: 'ACTIVE', areaType: 'ZONE' })}>{t('areas.new')}</Button>} />
      <div className="grid gap-3 xl:grid-cols-5">
        <div className="xl:col-span-3"><Map height={560} fitKey={String(p.rows.length)} shapes={p.rows.map((a, i) => ({ geojson: a.boundary, color: COLORS[i % COLORS.length], label: `${a.code} · ${n(a)}`, dashed: a.status !== 'ACTIVE' }))} /></div>
        <div className="xl:col-span-2">
          <Card className="mb-2"><Input placeholder={t('search')} onChange={(e) => p.setFilter('search', e.target.value)} /></Card>
          <p.ErrorView />
          <DataTable rows={p.rows} loading={p.loading} onRowClick={(r) => setOpenId(r.id)} columns={[
            { key: 'c', header: t('area'), render: (r: any) => <span><b>{r.code}</b> · {n(r)}<br /><span className="text-xs text-slate-500">{t(`st.${r.boundaryType}`)} · v{r.version}</span></span> },
            { key: 'k', header: t('areas.km2'), render: (r: any) => <span className="num">{fmtNum(Number(r.areaKm2), 2)}</span> },
            { key: 'b', header: t('branches'), render: (r: any) => <span className="num">{r.branchCount}</span> },
            { key: 'u', header: t('coordinators'), render: (r: any) => <span className="num">{r.coordinatorCount}</span> },
            { key: 's', header: t('status'), render: (r: any) => <Badge value={r.status} /> },
          ]} />
          <Pager meta={p.meta} onPage={p.setPage} />
        </div>
      </div>
      {openId && <AreaDetail id={openId} onClose={() => setOpenId(null)} onEdit={(a) => { setOpenId(null); setEdit(a); }} onDeleted={() => { setOpenId(null); p.reload(); invalidateLookups(); }} />}
      {edit && <AreaEditor initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); p.reload(); invalidateLookups(); }} />}
    </div>
  );
}

function AreaDetail({ id, onClose, onEdit, onDeleted }: { id: string; onClose: () => void; onEdit: (a: any) => void; onDeleted: () => void }) {
  const { t, n, fmtDate, fmtNum, err } = useI18n();
  const { can } = useAuth();
  const { data: a, error } = useFetch<any>(`/areas/${id}`);
  if (!a) return <Modal open title="…" onClose={onClose}><ErrorBox error={error} /></Modal>;
  const perf = a.performance ?? {};
  const pct = (v: number | null) => (v === null || v === undefined ? '—' : `${fmtNum(v, 1)}%`);
  return (
    <Modal open wide title={`${a.code} · ${n(a)}`} onClose={onClose} footer={can('areas.manage') && <>
      <Button variant="danger" onClick={() => confirm(t('areas.deleteConfirm')) && api.del(`/areas/${id}`).then(() => { toast(t('saved')); onDeleted(); }).catch((e) => toast(err(e), 'err'))}>{t('delete')}</Button>
      <Button onClick={() => onEdit({ ...a, centerLat: a.center?.coordinates?.[1], centerLng: a.center?.coordinates?.[0] })}>{t('edit')}</Button></>}>
      <div className="grid gap-3 md:grid-cols-2">
        <Map height={320} fitKey={id} shapes={[{ geojson: a.boundary, color: '#2563eb', label: a.code }]} markers={(a.branches ?? []).map((b: any) => ({ id: b.id, lat: b.lat, lng: b.lng, color: '#16a34a', label: `${b.code} · ${n(b)}` }))} />
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <Kpi label={t('areas.km2')} value={fmtNum(Number(a.areaKm2), 2)} /><Kpi label={t('kpi.completion')} value={pct(perf.completionRate)} tone="green" sub={`${perf.completedVisits ?? 0}/${perf.plannedVisits ?? 0} · 30d`} />
            <Kpi label={t('kpi.missedVisits')} value={fmtNum(perf.missedVisits ?? 0)} tone="red" /><Kpi label={t('kpi.stock')} value={fmtNum(perf.stockRecords ?? 0)} />
            <Kpi label={t('kpi.oos')} value={fmtNum(perf.oosRecords ?? 0)} tone="amber" sub={pct(perf.oosShare)} /><Kpi label={t('kpi.geoViolations')} value={fmtNum(perf.outsideAreaFixes ?? 0)} tone="red" />
          </div>
          <Card title={t('coordinators')}><ul className="space-y-1 text-sm">{(a.assignments ?? []).filter((x: any) => !x.effectiveTo).map((x: any) => <li key={x.id}>{n(x, 'fullName')} <span className="text-xs text-slate-500">({t(`st.${x.role}`)} · {x.employeeId})</span></li>)}</ul></Card>
        </div>
      </div>
      <Card className="mt-3" title={t('areas.versions')}>
        <DataTable rows={(a.versions ?? []).map((v: any) => ({ id: String(v.version), ...v }))} columns={[
          { key: 'v', header: '#', render: (v: any) => `v${v.version}` }, { key: 'r', header: t('reason'), render: (v: any) => v.changeReason ?? '—' },
          { key: 'b', header: t('audit.actor'), render: (v: any) => v.changedBy ?? '—' }, { key: 'c', header: t('time'), render: (v: any) => fmtDate(v.createdAt) },
        ]} />
      </Card>
    </Modal>
  );
}

function AreaEditor({ initial, onClose, onSaved }: { initial: any; onClose: () => void; onSaved: () => void }) {
  const { t, err } = useI18n();
  const [d, setD] = useState<any>({ ...initial });
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const isNew = !initial.id;
  const save = async () => {
    setBusy(true); setError(null);
    const body: any = { code: d.code, nameAr: d.nameAr, nameEn: d.nameEn || undefined, areaType: d.areaType || undefined, boundaryType: d.boundaryType, status: d.status, changeReason: d.changeReason || undefined };
    if (d.boundaryType === 'POLYGON') body.boundary = d.boundary; else Object.assign(body, { centerLat: Number(d.centerLat), centerLng: Number(d.centerLng), radiusM: Number(d.radiusM) });
    try { isNew ? await api.post('/areas', body) : await api.patch(`/areas/${initial.id}`, body); toast(t('saved')); onSaved(); }
    catch (e) { setError(e); toast(err(e), 'err'); } finally { setBusy(false); }
  };
  const circle = d.boundaryType === 'CIRCLE' && d.centerLat && d.centerLng && d.radiusM ? { lat: Number(d.centerLat), lng: Number(d.centerLng), radius: Number(d.radiusM) } : undefined;
  return (
    <Modal open wide title={isNew ? t('areas.new') : `${t('edit')} · ${initial.code}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button busy={busy} onClick={save} disabled={!d.code || !d.nameAr || (d.boundaryType === 'POLYGON' ? !d.boundary : !circle) || (!isNew && !d.changeReason)}>{t('save')}</Button></>}>
      <ErrorBox error={error} />
      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-2">
          <Field label={t('code')}><Input dir="ltr" value={d.code ?? ''} onChange={(e) => setD({ ...d, code: e.target.value.toUpperCase() })} /></Field>
          <Field label={t('nameAr')}><Input value={d.nameAr ?? ''} onChange={(e) => setD({ ...d, nameAr: e.target.value })} /></Field>
          <Field label={t('nameEn')}><Input dir="ltr" value={d.nameEn ?? ''} onChange={(e) => setD({ ...d, nameEn: e.target.value })} /></Field>
          <Field label={t('areas.shape')}><Select value={d.boundaryType} onChange={(e) => setD({ ...d, boundaryType: e.target.value })} options={['POLYGON', 'CIRCLE'].map((x) => ({ value: x, label: t(`st.${x}`) }))} /></Field>
          {d.boundaryType === 'CIRCLE' && <>
            <div className="grid grid-cols-2 gap-2"><Field label={t('latitude')}><Input dir="ltr" value={d.centerLat ?? ''} onChange={(e) => setD({ ...d, centerLat: e.target.value })} /></Field>
              <Field label={t('longitude')}><Input dir="ltr" value={d.centerLng ?? ''} onChange={(e) => setD({ ...d, centerLng: e.target.value })} /></Field></div>
            <Field label={t('areas.radius')}><Input type="number" min={50} max={100000} value={d.radiusM ?? ''} onChange={(e) => setD({ ...d, radiusM: e.target.value })} /></Field></>}
          <Field label={t('status')}><Select value={d.status} onChange={(e) => setD({ ...d, status: e.target.value })} options={['ACTIVE', 'INACTIVE'].map((x) => ({ value: x, label: t(`st.${x}`) }))} /></Field>
          {!isNew && <Field label={t('reason')} hint={t('areas.reasonHint')}><Input value={d.changeReason ?? ''} onChange={(e) => setD({ ...d, changeReason: e.target.value })} /></Field>}
        </div>
        <div className="md:col-span-2">
          <p className="mb-1 text-xs text-slate-600">{t('areas.draw')}</p>
          <Map key={d.boundaryType} height={440} fitKey={`${initial.id ?? "new"}-${d.boundaryType}`}
            shapes={d.boundaryType === 'POLYGON' ? (d.boundary ? [{ geojson: d.boundary, color: '#2563eb' }] : []) : circle ? [{ circle, color: '#2563eb' }] : []}
            draw={d.boundaryType === 'POLYGON' ? { onPolygon: (g) => setD((x: any) => ({ ...x, boundary: g })) } : null}
            onClick={d.boundaryType === 'CIRCLE' ? (lat, lng) => setD((x: any) => ({ ...x, centerLat: lat.toFixed(6), centerLng: lng.toFixed(6), radiusM: x.radiusM || 1500 })) : undefined} />
          {d.boundaryType === 'POLYGON' && d.boundary && <p className="mt-1 text-xs text-emerald-700">✓ {t('areas.drawn', { n: String((d.boundary.coordinates?.[0]?.length ?? 1) - 1) })}</p>}
        </div>
      </div>
    </Modal>
  );
}
