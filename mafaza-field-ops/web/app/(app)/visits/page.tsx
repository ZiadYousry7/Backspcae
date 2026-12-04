'use client';
import { useState } from 'react';
import { DataTable, Pager, useFetch, usePaged } from '@/components/DataTable';
import { Map } from '@/components/Map';
import { Photo } from '@/components/Photo';
import { TxDetail } from '@/components/TxDetail';
import { Badge, Button, Card, ErrorBox, Field, Input, Modal, PageHeader, Select, toast, useReasonPrompt } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { addDays, LK, todayCairo, useLookup, useUnitName } from '@/lib/lookups';

const STATUSES = ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'MISSED', 'BRANCH_CLOSED', 'CANCELLED', 'RESCHEDULED'];

export default function Visits() {
  const { t, n, fmtDate, err } = useI18n();
  const { can } = useAuth();
  const coords = useLookup<any>(LK.coordinators), areas = useLookup<any>(LK.areas), branches = useLookup<any>(LK.branches);
  const p = usePaged<any>('/scheduled-visits', { date: todayCairo() }, 50);
  const f = p.filters as Record<string, string>;
  const [modal, setModal] = useState<null | 'plan' | 'copy' | 'additional'>(null);
  const [resched, setResched] = useState<any | null>(null);
  const [visitId, setVisitId] = useState<string | null>(null);
  const [exc, setExc] = useState<any | null>(null);
  const reason = useReasonPrompt();
  const done = () => { setModal(null); setResched(null); setExc(null); p.reload(); };
  const decide = async (approvalId: string, decision: 'APPROVED' | 'REJECTED') => {
    const note = await reason.ask(decision === 'APPROVED' ? t('review.accept') : t('review.reject'));
    if (note) api.post(`/approvals/${approvalId}/visit-exception`, { decision, note }).then(() => { toast(t('saved')); p.reload(); }).catch((e) => toast(err(e), 'err'));
  };
  return (
    <div>
      {reason.node}
      <PageHeader title={t('nav.visits')} actions={can('visits.manage') && <>
        <Button variant="secondary" onClick={() => setModal('copy')}>{t('visits.copy')}</Button>
        <Button variant="secondary" onClick={() => setModal('additional')}>{t('visits.additional')}</Button>
        <Button onClick={() => setModal('plan')}>{t('visits.plan')}</Button></>} />
      <Card className="mb-3"><div className="grid items-end gap-2 md:grid-cols-6">
        <Field label={t('date')}><div className="flex gap-1">
          <Button size="sm" variant="secondary" onClick={() => p.setFilter('date', addDays(f.date || todayCairo(), -1))}>‹</Button>
          <Input type="date" value={f.date ?? ''} onChange={(e) => p.setFilter('date', e.target.value)} />
          <Button size="sm" variant="secondary" onClick={() => p.setFilter('date', addDays(f.date || todayCairo(), 1))}>›</Button></div></Field>
        <Field label={t('coordinator')}><Select value={f.coordinatorId ?? ''} onChange={(e) => p.setFilter('coordinatorId', e.target.value)} placeholder={t('all')} options={coords.map((c) => ({ value: c.id, label: n(c, 'fullName') }))} /></Field>
        <Field label={t('area')}><Select value={f.areaId ?? ''} onChange={(e) => p.setFilter('areaId', e.target.value)} placeholder={t('all')} options={areas.map((a) => ({ value: a.id, label: n(a) }))} /></Field>
        <Field label={t('branch')}><Select value={f.branchId ?? ''} onChange={(e) => p.setFilter('branchId', e.target.value)} placeholder={t('all')} options={branches.map((b) => ({ value: b.id, label: `${b.code} · ${n(b)}` }))} /></Field>
        <Field label={t('status')}><Select value={f.status ?? ''} onChange={(e) => p.setFilter('status', e.target.value)} placeholder={t('all')} options={STATUSES.map((s) => ({ value: s, label: t(`st.${s}`) }))} /></Field>
        <Button variant="secondary" onClick={() => p.setFilters({})}>{t('visits.allDates')}</Button>
      </div></Card>
      <p.ErrorView />
      <DataTable rows={p.rows} loading={p.loading} onRowClick={(r) => r.visitId && setVisitId(r.visitId)} columns={[
        { key: 'd', header: t('date'), render: (r: any) => <span className="num whitespace-nowrap">{r.scheduledDate} <span className="text-xs text-slate-500">#{r.visitOrder}</span></span> },
        { key: 'c', header: t('coordinator'), render: (r: any) => n(r, 'coordinatorName') },
        { key: 'b', header: t('branch'), render: (r: any) => <span>{r.branchCode} · {n(r, 'branchName')}<br /><span className="text-xs text-slate-500">{n(r, 'areaName')}{r.source !== 'PLANNED' ? ` · ${r.source}` : ''}</span></span> },
        { key: 'w', header: t('visits.window'), render: (r: any) => <span className="num">{r.startTime}–{r.endTime}</span> },
        { key: 'a', header: t('visits.actual'), render: (r: any) => r.actualStart ? <span className="text-xs">{fmtDate(r.actualStart)}{r.actualEnd ? ` → ${fmtDate(r.actualEnd).slice(-5)}` : ''}{r.actualDurationMin !== null ? ` (${t('minutes', { n: r.actualDurationMin })})` : ''}<br />
          {r.isLate && <Badge value="WARNING" label={`${t('visits.late')} ${t('minutes', { n: r.lateMinutes })}`} />} {r.verificationStatus && <Badge value={r.verificationStatus} />} {r.offline && <Badge value="INFO" label={t('offline')} />}</span> : '—' },
        { key: 'x', header: `${t('kpi.stock')} / OOS`, render: (r: any) => <span className="num">{r.stockCount} / {r.oosCount}</span> },
        { key: 's', header: t('status'), render: (r: any) => <span><Badge value={r.status} />{(r.exceptions ?? []).map((e: any) => <div key={e.id} className="mt-1 text-[11px]">
          <span className="text-slate-600">{t(`st.${e.type}`) || e.type}: {e.source === 'SYSTEM' && e.metadata?.lateMinutes !== undefined ? t('visits.lateBy', { n: e.metadata.lateMinutes }) : e.reason}</span>
          {e.approvalStatus && <Badge value={e.approvalStatus} />}
          {e.approvalStatus === 'PENDING' && can('visits.manage') && <span className="ms-1 inline-flex gap-1">
            <Button size="sm" onClick={(ev) => { ev.stopPropagation(); decide(e.approvalId, 'APPROVED'); }}>✓</Button>
            <Button size="sm" variant="danger" onClick={(ev) => { ev.stopPropagation(); decide(e.approvalId, 'REJECTED'); }}>✕</Button></span>}
        </div>)}</span> },
        { key: 'act', header: t('actions'), render: (r: any) => can('visits.manage') && r.status === 'PLANNED' && <div className="flex gap-1">
          <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); setResched(r); }}>{t('visits.reschedule')}</Button>
          <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setExc(r); }}>{t('visits.exception')}</Button></div> },
      ]} />
      <Pager meta={p.meta} onPage={p.setPage} />
      {modal === 'plan' && <PlanModal date={f.date || todayCairo()} coordinatorId={f.coordinatorId} onClose={() => setModal(null)} onDone={done} />}
      {modal === 'copy' && <CopyModal date={f.date || todayCairo()} coordinatorId={f.coordinatorId} onClose={() => setModal(null)} onDone={done} />}
      {modal === 'additional' && <AdditionalModal date={f.date || todayCairo()} onClose={() => setModal(null)} onDone={done} />}
      {resched && <RescheduleModal sv={resched} onClose={() => setResched(null)} onDone={done} />}
      {exc && <ExceptionModal sv={exc} onClose={() => setExc(null)} onDone={done} />}
      {visitId && <VisitDetail id={visitId} onClose={() => setVisitId(null)} />}
    </div>
  );
}

function useCoordBranches(coordinatorId?: string) {
  const coords = useLookup<any>(LK.coordinators), branches = useLookup<any>(LK.branches);
  const c = coords.find((x) => x.id === coordinatorId);
  const areaIds = new Set((c?.areas ?? []).map((a: any) => a.id));
  return { coords, branches: branches.filter((b) => b.status === 'ACTIVE' && (!c || areaIds.has(b.areaId))) };
}

function ScheduleHint({ coordinatorId, date }: { coordinatorId?: string; date: string }) {
  const { t } = useI18n();
  const { data } = useFetch<any[]>(coordinatorId && date ? `/schedules/calendar${qs({ coordinatorId, from: date, to: date })}` : null);
  const day = data?.[0]?.days?.[0];
  if (!day) return null;
  const ex = day.exceptions?.[0];
  return <p className={`text-xs ${day.windows.length && !ex ? 'text-emerald-700' : 'text-red-700'}`}>
    {t('schedules.calendar')}: {ex ? `${t(`st.${ex.type}`)} — ${ex.reason}` : day.windows.length ? day.windows.map((w: any) => `${w.start}–${w.end}`).join(', ') : t('visits.noWork')}</p>;
}

function PlanModal({ date, coordinatorId, onClose, onDone }: { date: string; coordinatorId?: string; onClose: () => void; onDone: () => void }) {
  const { t, n, err } = useI18n();
  const [d, setD] = useState<any>({ coordinatorId: coordinatorId ?? '', planDate: date < todayCairo() ? todayCairo() : date, notes: '', visits: [{ branchId: '', startTime: '10:00', endTime: '11:00' }] });
  const { coords, branches } = useCoordBranches(d.coordinatorId);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const setV = (i: number, k: string, v: string) => setD((x: any) => ({ ...x, visits: x.visits.map((y: any, j: number) => (j === i ? { ...y, [k]: v } : y)) }));
  const submit = async () => {
    setBusy(true); setError(null);
    try { await api.post('/visit-plans', { coordinatorId: d.coordinatorId, planDate: d.planDate, notes: d.notes || undefined, visits: d.visits.map((v: any, i: number) => ({ ...v, visitOrder: i + 1 })) }); toast(t('saved')); onDone(); }
    catch (e) { setError(e); toast(err(e), 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal open wide title={t('visits.plan')} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button>
      <Button busy={busy} disabled={!d.coordinatorId || d.visits.some((v: any) => !v.branchId)} onClick={submit}>{t('save')}</Button></>}>
      <ErrorBox error={error} />
      <div className="grid gap-2 md:grid-cols-3">
        <Field label={t('coordinator')}><Select value={d.coordinatorId} onChange={(e) => setD({ ...d, coordinatorId: e.target.value })} placeholder="—" options={coords.map((c) => ({ value: c.id, label: n(c, 'fullName') }))} /></Field>
        <Field label={t('date')}><Input type="date" min={todayCairo()} value={d.planDate} onChange={(e) => setD({ ...d, planDate: e.target.value })} /></Field>
        <Field label={t('notes')}><Input value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} /></Field>
      </div>
      <ScheduleHint coordinatorId={d.coordinatorId} date={d.planDate} />
      <p className="my-2 text-xs text-slate-500">{t('visits.planNote')}</p>
      <div className="space-y-1">{d.visits.map((v: any, i: number) => <div key={i} className="flex flex-wrap items-center gap-2">
        <span className="num w-6 text-center text-xs text-slate-500">{i + 1}</span>
        <div className="min-w-64 flex-1"><Select value={v.branchId} onChange={(e) => setV(i, 'branchId', e.target.value)} placeholder={t('branch')} options={branches.map((b) => ({ value: b.id, label: `${b.code} · ${n(b)}` }))} /></div>
        <Input type="time" className="w-28" value={v.startTime} onChange={(e) => setV(i, 'startTime', e.target.value)} />–<Input type="time" className="w-28" value={v.endTime} onChange={(e) => setV(i, 'endTime', e.target.value)} />
        <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => setD((x: any) => { const a = [...x.visits]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; return { ...x, visits: a }; })}>↑</Button>
        <Button size="sm" variant="ghost" disabled={d.visits.length === 1} onClick={() => setD((x: any) => ({ ...x, visits: x.visits.filter((_: any, j: number) => j !== i) }))}>✕</Button>
      </div>)}</div>
      <Button className="mt-2" size="sm" variant="secondary" onClick={() => setD((x: any) => { const last = x.visits[x.visits.length - 1]; return { ...x, visits: [...x.visits, { branchId: '', startTime: last?.endTime ?? '10:00', endTime: last ? `${String(Math.min(23, Number(last.endTime.slice(0, 2)) + 1)).padStart(2, '0')}${last.endTime.slice(2)}` : '11:00' }] }; })}>+ {t('branch')}</Button>
    </Modal>
  );
}

function CopyModal({ date, coordinatorId, onClose, onDone }: { date: string; coordinatorId?: string; onClose: () => void; onDone: () => void }) {
  const { t, n, err } = useI18n();
  const coords = useLookup<any>(LK.coordinators);
  const [d, setD] = useState({ coordinatorId: coordinatorId ?? '', fromDate: date });
  const [sel, setSel] = useState<Set<string>>(new Set());
  const days = Array.from({ length: 21 }, (_, i) => addDays(todayCairo(), i + 1));
  const submit = () => api.post<any>('/visit-plans/copy', { ...d, toDates: [...sel].sort() }).then((r) => { toast(`${t('saved')}${r?.created !== undefined ? ` · ${r.created}` : ''}`); onDone(); }).catch((e) => toast(err(e), 'err'));
  return (
    <Modal open title={t('visits.copy')} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button disabled={!d.coordinatorId || !sel.size} onClick={submit}>{t('save')} ({sel.size})</Button></>}>
      <div className="grid gap-2 md:grid-cols-2">
        <Field label={t('coordinator')}><Select value={d.coordinatorId} onChange={(e) => setD({ ...d, coordinatorId: e.target.value })} placeholder="—" options={coords.map((c) => ({ value: c.id, label: n(c, 'fullName') }))} /></Field>
        <Field label={`${t('date')} (${t('from')})`}><Input type="date" value={d.fromDate} onChange={(e) => setD({ ...d, fromDate: e.target.value })} /></Field>
      </div>
      <p className="mb-1 mt-3 text-xs text-slate-600">{t('visits.copyTo')}</p>
      <div className="grid grid-cols-3 gap-1 md:grid-cols-7">{days.map((x) => <label key={x} className={`flex flex-col items-center rounded border p-1 text-xs ${sel.has(x) ? 'border-brand-600 bg-brand-50' : ''}`}>
        <input type="checkbox" checked={sel.has(x)} onChange={() => { const s = new Set(sel); s.has(x) ? s.delete(x) : s.add(x); setSel(s); }} />
        <span>{t(`day.${new Date(`${x}T12:00:00Z`).getUTCDay()}`)}</span><span className="num text-slate-500">{x.slice(5)}</span></label>)}</div>
    </Modal>
  );
}

function AdditionalModal({ date, onClose, onDone }: { date: string; onClose: () => void; onDone: () => void }) {
  const { t, n, err } = useI18n();
  const [d, setD] = useState<any>({ coordinatorId: '', branchId: '', date: date < todayCairo() ? todayCairo() : date, startTime: '15:00', endTime: '16:00', reason: '' });
  const { coords, branches } = useCoordBranches(d.coordinatorId);
  const submit = () => api.post('/scheduled-visits/additional', d).then(() => { toast(t('saved')); onDone(); }).catch((e) => toast(err(e), 'err'));
  return (
    <Modal open title={t('visits.additional')} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button disabled={!d.coordinatorId || !d.branchId || d.reason.length < 3} onClick={submit}>{t('save')}</Button></>}>
      <div className="grid gap-2 md:grid-cols-2">
        <Field label={t('coordinator')}><Select value={d.coordinatorId} onChange={(e) => setD({ ...d, coordinatorId: e.target.value, branchId: '' })} placeholder="—" options={coords.map((c) => ({ value: c.id, label: n(c, 'fullName') }))} /></Field>
        <Field label={t('branch')}><Select value={d.branchId} onChange={(e) => setD({ ...d, branchId: e.target.value })} placeholder="—" options={branches.map((b) => ({ value: b.id, label: `${b.code} · ${n(b)}` }))} /></Field>
        <Field label={t('date')}><Input type="date" min={todayCairo()} value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2"><Field label={t('from')}><Input type="time" value={d.startTime} onChange={(e) => setD({ ...d, startTime: e.target.value })} /></Field><Field label={t('to')}><Input type="time" value={d.endTime} onChange={(e) => setD({ ...d, endTime: e.target.value })} /></Field></div>
        <div className="md:col-span-2"><Field label={t('reason')}><Input value={d.reason} onChange={(e) => setD({ ...d, reason: e.target.value })} /></Field></div>
      </div>
      <ScheduleHint coordinatorId={d.coordinatorId} date={d.date} />
    </Modal>
  );
}

function RescheduleModal({ sv, onClose, onDone }: { sv: any; onClose: () => void; onDone: () => void }) {
  const { t, n, err } = useI18n();
  const [d, setD] = useState({ newDate: sv.scheduledDate < todayCairo() ? todayCairo() : sv.scheduledDate, startTime: sv.startTime, endTime: sv.endTime, reason: '' });
  const submit = () => api.post(`/scheduled-visits/${sv.id}/reschedule`, d).then(() => { toast(t('saved')); onDone(); }).catch((e) => toast(err(e), 'err'));
  return (
    <Modal open title={`${t('visits.reschedule')} · ${sv.branchCode} · ${n(sv, 'coordinatorName')}`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button disabled={d.reason.length < 3} onClick={submit}>{t('save')}</Button></>}>
      <div className="grid gap-2 md:grid-cols-3">
        <Field label={t('date')}><Input type="date" min={todayCairo()} value={d.newDate} onChange={(e) => setD({ ...d, newDate: e.target.value })} /></Field>
        <Field label={t('from')}><Input type="time" value={d.startTime} onChange={(e) => setD({ ...d, startTime: e.target.value })} /></Field>
        <Field label={t('to')}><Input type="time" value={d.endTime} onChange={(e) => setD({ ...d, endTime: e.target.value })} /></Field>
        <div className="md:col-span-3"><Field label={t('reason')}><Input value={d.reason} onChange={(e) => setD({ ...d, reason: e.target.value })} /></Field></div>
      </div>
      <ScheduleHint coordinatorId={sv.coordinatorId} date={d.newDate} />
    </Modal>
  );
}

function ExceptionModal({ sv, onClose, onDone }: { sv: any; onClose: () => void; onDone: () => void }) {
  const { t, n, err } = useI18n();
  const [d, setD] = useState({ type: 'CANCELLED', reason: '' });
  const submit = () => api.post(`/scheduled-visits/${sv.id}/exception`, d).then(() => { toast(t('saved')); onDone(); }).catch((e) => toast(err(e), 'err'));
  return (
    <Modal open title={`${t('visits.exception')} · ${sv.branchCode} · ${n(sv, 'coordinatorName')}`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button disabled={d.reason.length < 3} onClick={submit}>{t('save')}</Button></>}>
      <div className="grid gap-2">
        <Field label={t('status')}><Select value={d.type} onChange={(e) => setD({ ...d, type: e.target.value })} options={['CANCELLED', 'MISSED', 'BRANCH_CLOSED', 'LATE_ARRIVAL'].map((x) => ({ value: x, label: t(`st.${x}`) }))} /></Field>
        <Field label={t('reason')}><Input value={d.reason} onChange={(e) => setD({ ...d, reason: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function VisitDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { t, n, fmtDate, fmtNum } = useI18n();
  const unitName = useUnitName();
  const { data: v, error, reload } = useFetch<any>(`/visits/${id}`);
  const [tx, setTx] = useState<{ kind: 'stock' | 'oos'; id: string } | null>(null);
  if (!v) return <Modal open title="…" onClose={onClose}><ErrorBox error={error} /></Modal>;
  const pts = [v.startLat && { id: 's', lat: v.startLat, lng: v.startLng, color: '#2563eb', label: t('visits.start') }, v.completeLat && { id: 'c', lat: v.completeLat, lng: v.completeLng, color: '#9333ea', label: t('visits.end') }].filter(Boolean) as any[];
  return (
    <Modal open wide title={`${n(v, 'branchName')} · ${n(v, 'coordinatorName')} · ${v.scheduledDate}`} onClose={onClose}>
      <div className="grid gap-3 md:grid-cols-2">
        <Map height={300} fitKey={id} markers={[{ id: 'b', lat: v.branchLat, lng: v.branchLng, color: '#16a34a', label: n(v, 'branchName') }, ...pts]} shapes={[{ circle: { lat: v.branchLat, lng: v.branchLng, radius: v.geofenceRadiusM }, color: '#16a34a' }]} />
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
          <dt className="text-slate-500">{t('visits.window')}</dt><dd className="num">{v.scheduledStartTime}–{v.scheduledEndTime}</dd>
          <dt className="text-slate-500">{t('visits.start')}</dt><dd>{fmtDate(v.started_at)}</dd>
          <dt className="text-slate-500">{t('visits.end')}</dt><dd>{fmtDate(v.completed_at)}</dd>
          <dt className="text-slate-500">{t('distance')}</dt><dd className="num">{v.start_distance_m !== null ? fmtNum(Number(v.start_distance_m), 0) : '—'} / {v.geofenceRadiusM}</dd>
          <dt className="text-slate-500">{t('accuracy')}</dt><dd className="num">{v.start_accuracy_m ?? '—'}</dd>
          <dt className="text-slate-500">{t('status')}</dt><dd><Badge value={v.status} /> {v.verification_status && <Badge value={v.verification_status} />}</dd>
          <dt className="text-slate-500">{t('visits.late')}</dt><dd>{v.is_late ? `${v.late_minutes} min` : t('no')}</dd>
          <dt className="text-slate-500">{t('offline')}</dt><dd>{v.offline ? t('yes') : t('no')}</dd>
          <dt className="text-slate-500">{t('risk')}</dt><dd>{v.risk_level ? <Badge value={v.risk_level} /> : '—'}</dd>
          {v.notes && <><dt className="text-slate-500">{t('notes')}</dt><dd>{v.notes}</dd></>}
        </dl>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Card title={`${t('kpi.stock')} (${v.stock.length})`}><DataTable rows={v.stock} onRowClick={(r: any) => setTx({ kind: 'stock', id: r.id })} columns={[
          { key: 's', header: t('sku'), render: (r: any) => <span>{r.skuCode}<br /><span className="text-xs text-slate-500">{n(r, 'productName')}</span></span> },
          { key: 'q', header: t('quantity'), render: (r: any) => <span className="num">{fmtNum(r.quantity)} {unitName(r.unitCode)}</span> },
          { key: 'st', header: t('status'), render: (r: any) => <span><Badge value={r.status} />{r.flagged && <Badge value="WARNING" label={t('flagged')} />}</span> },
        ]} /></Card>
        <Card title={`${t('kpi.oos')} (${v.oos.length})`}><DataTable rows={v.oos} onRowClick={(r: any) => setTx({ kind: 'oos', id: r.id })} columns={[
          { key: 's', header: t('sku'), render: (r: any) => <span>{r.skuCode}<br /><span className="text-xs text-slate-500">{n(r, 'productName')} · {t(`st.${r.reason}`)}</span></span> },
          { key: 'p', header: t('photo'), render: (r: any) => r.attachmentId ? <Photo id={r.attachmentId} className="h-12 w-12" /> : '—' },
          { key: 'st', header: t('status'), render: (r: any) => <Badge value={r.status} /> },
        ]} /></Card>
      </div>
      {tx && <TxDetail kind={tx.kind} id={tx.id} onClose={() => setTx(null)} onChanged={reload} />}
    </Modal>
  );
}
