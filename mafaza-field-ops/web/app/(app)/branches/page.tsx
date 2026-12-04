'use client';
import { useMemo, useState } from 'react';
import { DataTable, Pager, useFetch, usePaged } from '@/components/DataTable';
import { ImportModal } from '@/components/ImportModal';
import { Map } from '@/components/Map';
import { Badge, Button, Card, ErrorBox, Field, Input, Modal, PageHeader, Select, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { invalidateLookups, LK, useLookup } from '@/lib/lookups';

export default function Branches() {
  const { t, n, fmtDate } = useI18n();
  const { can } = useAuth();
  const areas = useLookup<any>(LK.areas);
  const p = usePaged<any>('/branches', {}, 100);
  const f = p.filters as Record<string, string>;
  const [edit, setEdit] = useState<any | null>(null);
  const [assort, setAssort] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  return (
    <div>
      <PageHeader title={t('nav.branches')} actions={can('branches.manage') && <>
        <Button variant="secondary" onClick={() => setImporting(true)}>{t('import.title')}</Button>
        <Button onClick={() => setEdit({ status: 'ACTIVE', geofenceRadiusM: 150, minDurationMinutes: 20 })}>{t('branches.new')}</Button></>} />
      <Card className="mb-3"><div className="grid gap-2 md:grid-cols-3">
        <Input placeholder={t('search')} value={f.search ?? ''} onChange={(e) => p.setFilter('search', e.target.value)} />
        <Select value={f.areaId ?? ''} onChange={(e) => p.setFilter('areaId', e.target.value)} placeholder={`${t('area')}: ${t('all')}`} options={areas.map((a) => ({ value: a.id, label: n(a) }))} />
        <Select value={f.status ?? ''} onChange={(e) => p.setFilter('status', e.target.value)} placeholder={`${t('status')}: ${t('all')}`} options={['ACTIVE', 'INACTIVE'].map((x) => ({ value: x, label: t(`st.${x}`) }))} />
      </div></Card>
      <div className="grid gap-3 xl:grid-cols-5">
        <div className="xl:col-span-2"><Map height={520} fitKey={`${f.areaId ?? ''}${p.rows.length}`}
          shapes={areas.filter((a) => !f.areaId || a.id === f.areaId).map((a) => ({ geojson: a.boundary, color: '#94a3b8', label: a.code, dashed: true }))}
          markers={p.rows.map((b) => ({ id: b.id, lat: b.lat, lng: b.lng, color: b.status !== 'ACTIVE' ? '#94a3b8' : b.insideArea ? '#16a34a' : '#dc2626', label: `${b.code} · ${n(b)}`, lines: [[t('area'), n(b, 'areaName')], [t('geofence'), String(b.geofenceRadiusM)]], onClick: () => setEdit(toForm(b)) }))} /></div>
        <div className="xl:col-span-3">
          <p.ErrorView />
          <DataTable rows={p.rows} loading={p.loading} onRowClick={(r) => can('branches.manage') && setEdit(toForm(r))} columns={[
            { key: 'c', header: t('branch'), render: (r: any) => <span><b>{r.code}</b> · {n(r)}<br /><span className="text-xs text-slate-500">{r.chain ?? ''} {r.address ? `· ${r.address}` : ''}</span></span> },
            { key: 'a', header: t('area'), render: (r: any) => <span>{r.areaCode}{!r.insideArea && <Badge value="CRITICAL" label={t('branches.outside')} />}</span> },
            { key: 'g', header: t('geofence'), render: (r: any) => <span className="num">{r.geofenceRadiusM}</span> },
            { key: 's', header: t('branches.assortment'), render: (r: any) => <button className="text-brand-700 hover:underline" onClick={(e) => { e.stopPropagation(); setAssort(r.id); }}>{r.assortmentSize || t('branches.allSkus')}</button> },
            { key: 'l', header: t('lastSeen'), render: (r: any) => <span className="text-xs">{fmtDate(r.lastVisitAt)}</span> },
            { key: 'st', header: t('status'), render: (r: any) => <Badge value={r.status} /> },
          ]} />
          <Pager meta={p.meta} onPage={p.setPage} />
        </div>
      </div>
      {edit && <BranchEditor initial={edit} areas={areas} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); p.reload(); invalidateLookups(); }} />}
      {assort && <Assortment id={assort} onClose={() => setAssort(null)} onSaved={() => { setAssort(null); p.reload(); }} />}
      {importing && <ImportModal base="/branches" name="branches" onClose={() => setImporting(false)} onDone={() => { setImporting(false); p.reload(); invalidateLookups(); }} />}
    </div>
  );
}

const toForm = (b: any) => ({ ...b, minDurationMinutes: b.visitRequirements?.minDurationMinutes ?? '', frequencyPerWeek: b.visitRequirements?.frequencyPerWeek ?? '' });

function BranchEditor({ initial, areas, onClose, onSaved }: { initial: any; areas: any[]; onClose: () => void; onSaved: () => void }) {
  const { t, n, err } = useI18n();
  const { can } = useAuth();
  const [d, setD] = useState<any>(initial);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const area = areas.find((a) => a.id === d.areaId);
  const set = (k: string, v: unknown) => setD((x: any) => ({ ...x, [k]: v }));
  const save = async () => {
    setBusy(true); setError(null);
    const body = {
      code: d.code, nameAr: d.nameAr, nameEn: d.nameEn || undefined, chain: d.chain || undefined, address: d.address || undefined,
      lat: Number(d.lat), lng: Number(d.lng), geofenceRadiusM: Number(d.geofenceRadiusM), areaId: d.areaId, status: d.status,
      visitRequirements: { ...(d.minDurationMinutes ? { minDurationMinutes: Number(d.minDurationMinutes) } : {}), ...(d.frequencyPerWeek ? { frequencyPerWeek: Number(d.frequencyPerWeek) } : {}) },
    };
    try { initial.id ? await api.patch(`/branches/${initial.id}`, body) : await api.post('/branches', body); toast(t('saved')); onSaved(); }
    catch (e) { setError(e); toast(err(e), 'err'); } finally { setBusy(false); }
  };
  const ok = d.code && d.nameAr && d.areaId && Number.isFinite(Number(d.lat)) && d.lat !== '' && d.lat !== undefined;
  return (
    <Modal open wide title={initial.id ? `${t('edit')} · ${initial.code}` : t('branches.new')} onClose={onClose} footer={<>
      {initial.id && can('branches.manage') && <Button variant="danger" onClick={() => confirm(t('branches.deleteConfirm')) && api.del(`/branches/${initial.id}`).then(() => { toast(t('saved')); onSaved(); }).catch((e) => toast(err(e), 'err'))}>{t('delete')}</Button>}
      <Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button busy={busy} disabled={!ok || !can('branches.manage')} onClick={save}>{t('save')}</Button></>}>
      <ErrorBox error={error} />
      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-2">
          <Field label={t('code')}><Input dir="ltr" value={d.code ?? ''} onChange={(e) => set('code', e.target.value.toUpperCase())} /></Field>
          <Field label={t('nameAr')}><Input value={d.nameAr ?? ''} onChange={(e) => set('nameAr', e.target.value)} /></Field>
          <Field label={t('nameEn')}><Input dir="ltr" value={d.nameEn ?? ''} onChange={(e) => set('nameEn', e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-2"><Field label={t('chain')}><Input value={d.chain ?? ''} onChange={(e) => set('chain', e.target.value)} /></Field>
            <Field label={t('status')}><Select value={d.status} onChange={(e) => set('status', e.target.value)} options={['ACTIVE', 'INACTIVE'].map((x) => ({ value: x, label: t(`st.${x}`) }))} /></Field></div>
          <Field label={t('address')}><Input value={d.address ?? ''} onChange={(e) => set('address', e.target.value)} /></Field>
          <Field label={t('area')}><Select value={d.areaId ?? ''} onChange={(e) => set('areaId', e.target.value)} placeholder="—" options={areas.map((a) => ({ value: a.id, label: `${a.code} · ${n(a)}` }))} /></Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label={t('geofence')}><Input type="number" min={10} max={5000} value={d.geofenceRadiusM ?? ''} onChange={(e) => set('geofenceRadiusM', e.target.value)} /></Field>
            <Field label={t('branches.minMin')}><Input type="number" min={0} value={d.minDurationMinutes ?? ''} onChange={(e) => set('minDurationMinutes', e.target.value)} /></Field>
            <Field label={t('branches.perWeek')}><Input type="number" min={0} value={d.frequencyPerWeek ?? ''} onChange={(e) => set('frequencyPerWeek', e.target.value)} /></Field>
          </div>
        </div>
        <div className="md:col-span-2">
          <p className="mb-1 text-xs text-slate-600">{t('branches.pick')}</p>
          <Map height={420} fitKey={`${d.areaId}`} onClick={(lat, lng) => setD((x: any) => ({ ...x, lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) }))}
            shapes={[...(area ? [{ geojson: area.boundary, color: '#2563eb', label: area.code }] : []), ...(d.lat !== undefined && d.lat !== '' ? [{ circle: { lat: Number(d.lat), lng: Number(d.lng), radius: Number(d.geofenceRadiusM) || 150 }, color: '#16a34a' }] : [])]}
            markers={d.lat !== undefined && d.lat !== '' ? [{ id: 'x', lat: Number(d.lat), lng: Number(d.lng), color: '#16a34a', label: d.code }] : []} />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Field label={t('latitude')}><Input dir="ltr" value={d.lat ?? ''} onChange={(e) => set('lat', e.target.value)} /></Field>
            <Field label={t('longitude')}><Input dir="ltr" value={d.lng ?? ''} onChange={(e) => set('lng', e.target.value)} /></Field>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function Assortment({ id, onClose, onSaved }: { id: string; onClose: () => void; onSaved: () => void }) {
  const { t, n, err } = useI18n();
  const { can } = useAuth();
  const skus = useLookup<any>(LK.skus);
  const { data: b } = useFetch<any>(`/branches/${id}`);
  const [sel, setSel] = useState<Set<string> | null>(null);
  const [q, setQ] = useState('');
  const current = useMemo(() => sel ?? new Set<string>((b?.assortment ?? []).map((x: any) => x.skuId ?? x.id)), [sel, b]);
  const toggle = (sid: string) => { const s = new Set(current); s.has(sid) ? s.delete(sid) : s.add(sid); setSel(s); };
  const list = skus.filter((s) => s.status === 'ACTIVE' && (!q || `${s.skuCode} ${s.nameAr} ${s.nameEn} ${s.barcode}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <Modal open wide title={`${t('branches.assortment')} · ${b ? `${b.code} · ${n(b)}` : ''}`} onClose={onClose} footer={<>
      <Button variant="secondary" onClick={onClose}>{t('cancel')}</Button>
      <Button disabled={!can('branches.manage')} onClick={() => api.put(`/branches/${id}/assortment`, { skuIds: [...current] }).then(() => { toast(t('saved')); onSaved(); }).catch((e) => toast(err(e), 'err'))}>{t('save')} ({current.size})</Button></>}>
      <p className="mb-2 text-xs text-slate-500">{t('branches.assortNote')}</p>
      <div className="mb-2 flex gap-2"><Input placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <Button size="sm" variant="secondary" onClick={() => setSel(new Set([...current, ...list.map((s) => s.id)]))}>{t('all')}</Button>
        <Button size="sm" variant="secondary" onClick={() => setSel(new Set())}>{t('none')}</Button></div>
      <div className="grid max-h-[50vh] gap-1 overflow-auto md:grid-cols-2">
        {list.map((s) => <label key={s.id} className="flex items-center gap-2 rounded border px-2 py-1 text-sm hover:bg-slate-50">
          <input type="checkbox" checked={current.has(s.id)} onChange={() => toggle(s.id)} />
          <span><b className="num">{s.skuCode}</b> · {n(s)} <span className="text-xs text-slate-500">{s.unitCode} · {n(s, 'categoryName')}</span></span></label>)}
      </div>
    </Modal>
  );
}
