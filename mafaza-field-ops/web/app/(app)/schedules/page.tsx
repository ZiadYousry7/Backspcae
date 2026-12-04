'use client';
import { useState } from 'react';
import { DataTable, useFetch } from '@/components/DataTable';
import { Badge, Button, Card, ErrorBox, Field, Input, Modal, PageHeader, Select, toast } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { addDays, LK, todayCairo, useLookup } from '@/lib/lookups';

const WEEK = [6, 0, 1, 2, 3, 4, 5]; // Saturday-first (Egypt)
interface Day { day: number; start: string; end: string; breaks?: { start: string; end: string }[] }
type Tab = 'schedules' | 'calendar' | 'exceptions';

export default function Schedules() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('schedules');
  return (
    <div>
      <PageHeader title={t('nav.schedules')} />
      <div className="mb-3 flex gap-1 border-b">
        {(['schedules', 'calendar', 'exceptions'] as Tab[]).map((k) => <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === k ? 'border-brand-600 font-semibold text-brand-700' : 'border-transparent text-slate-600'}`}>{t(k === 'schedules' ? 'nav.schedules' : k === 'calendar' ? 'schedules.calendar' : 'schedules.exceptions')}</button>)}
      </div>
      {tab === 'schedules' ? <List /> : tab === 'calendar' ? <Calendar /> : <Exceptions />}
    </div>
  );
}

function List() {
  const { t, n } = useI18n();
  const { can } = useAuth();
  const coords = useLookup<any>(LK.coordinators);
  const [cid, setCid] = useState('');
  const { data, error, reload } = useFetch<any[]>(`/schedules${qs({ coordinatorId: cid })}`);
  const [edit, setEdit] = useState<any | null>(null);
  const dn = (d: number) => t(`day.${d}`);
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="w-64"><Select value={cid} onChange={(e) => setCid(e.target.value)} placeholder={`${t('coordinator')}: ${t('all')}`} options={coords.map((c) => ({ value: c.id, label: n(c, 'fullName') }))} /></div>
        {can('schedules.manage') && <Button onClick={() => setEdit({ name: 'Standard schedule', effectiveStart: todayCairo(), status: 'ACTIVE', coordinatorId: cid, days: [0, 1, 2, 3, 4].map((day) => ({ day, start: '09:00', end: '17:00', breaks: [{ start: '13:00', end: '13:30' }] })) })}>{t('schedules.new')}</Button>}
      </div>
      <ErrorBox error={error} />
      <DataTable rows={data ?? []} onRowClick={(r) => can('schedules.manage') && setEdit({ ...r, effectiveStart: String(r.effectiveStart).slice(0, 10), effectiveEnd: r.effectiveEnd ? String(r.effectiveEnd).slice(0, 10) : '' })} columns={[
        { key: 'c', header: t('coordinator'), render: (r: any) => <span>{n(r, 'coordinatorName')}<br /><span className="text-xs text-slate-500">{r.employeeId} · {r.areaNameAr ?? ''}</span></span> },
        { key: 'n', header: t('details'), render: (r: any) => <span>{r.name} <span className="text-xs text-slate-500">v{r.currentVersion}</span></span> },
        { key: 'e', header: t('schedules.effective'), render: (r: any) => <span className="num text-xs">{String(r.effectiveStart).slice(0, 10)} → {r.effectiveEnd ? String(r.effectiveEnd).slice(0, 10) : '∞'}</span> },
        { key: 'd', header: t('schedules.days'), render: (r: any) => <span className="flex flex-wrap gap-x-2 text-xs">{WEEK.filter((w) => r.days.some((d: Day) => d.day === w)).map((w) => { const d = r.days.find((x: Day) => x.day === w); return <span key={w}>{dn(w)} <bdi dir="ltr" className="num">{d.start}–{d.end}</bdi></span>; })}</span> },
        { key: 's', header: t('status'), render: (r: any) => <Badge value={r.status} /> },
      ]} />
      {edit && <ScheduleEditor initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}

function ScheduleEditor({ initial, onClose, onSaved }: { initial: any; onClose: () => void; onSaved: () => void }) {
  const { t, n, fmtDate, err } = useI18n();
  const coords = useLookup<any>(LK.coordinators), areas = useLookup<any>(LK.areas);
  const [d, setD] = useState<any>({ ...initial, days: (initial.days ?? []).map((x: Day) => ({ ...x, breaks: [...(x.breaks ?? [])] })) });
  const { data: full } = useFetch<any>(initial.id ? `/schedules/${initial.id}` : null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const day = (w: number) => d.days.find((x: Day) => x.day === w) as Day | undefined;
  const setDay = (w: number, patch: Partial<Day> | null) => setD((x: any) => ({ ...x, days: patch === null ? x.days.filter((y: Day) => y.day !== w) : x.days.some((y: Day) => y.day === w) ? x.days.map((y: Day) => (y.day === w ? { ...y, ...patch } : y)) : [...x.days, { day: w, start: '09:00', end: '17:00', breaks: [], ...patch }] }));
  const save = async () => {
    setBusy(true); setError(null);
    const body = { coordinatorId: d.coordinatorId, areaId: d.areaId || undefined, name: d.name, effectiveStart: d.effectiveStart, effectiveEnd: d.effectiveEnd || undefined, status: d.status, changeReason: d.changeReason || undefined,
      days: d.days.map((x: Day) => ({ day: x.day, start: x.start, end: x.end, breaks: (x.breaks ?? []).filter((b) => b.start && b.end) })) };
    try { initial.id ? await api.patch(`/schedules/${initial.id}`, body) : await api.post('/schedules', body); toast(t('saved')); onSaved(); }
    catch (e) { setError(e); toast(err(e), 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal open wide title={initial.id ? `${t('edit')} · ${n(initial, 'coordinatorName')}` : t('schedules.new')} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button busy={busy} disabled={!d.coordinatorId || !d.days.length || (initial.id && !d.changeReason)} onClick={save}>{t('save')}</Button></>}>
      <ErrorBox error={error} />
      <div className="grid gap-2 md:grid-cols-3">
        <Field label={t('coordinator')}><Select disabled={!!initial.id} value={d.coordinatorId ?? ''} onChange={(e) => setD({ ...d, coordinatorId: e.target.value })} placeholder="—" options={coords.map((c) => ({ value: c.id, label: n(c, 'fullName') }))} /></Field>
        <Field label={t('area')}><Select value={d.areaId ?? ''} onChange={(e) => setD({ ...d, areaId: e.target.value })} placeholder="—" options={areas.map((a) => ({ value: a.id, label: n(a) }))} /></Field>
        <Field label={t('nameEn')}><Input value={d.name ?? ''} onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
        <Field label={`${t('schedules.effective')} ${t('from')}`}><Input type="date" value={d.effectiveStart ?? ''} onChange={(e) => setD({ ...d, effectiveStart: e.target.value })} /></Field>
        <Field label={`${t('schedules.effective')} ${t('to')}`} hint={t('schedules.endHint')}><Input type="date" value={d.effectiveEnd ?? ''} onChange={(e) => setD({ ...d, effectiveEnd: e.target.value })} /></Field>
        <Field label={t('status')}><Select value={d.status} onChange={(e) => setD({ ...d, status: e.target.value })} options={['ACTIVE', 'INACTIVE'].map((x) => ({ value: x, label: t(`st.${x}`) }))} /></Field>
      </div>
      <h4 className="mb-1 mt-3 text-sm font-semibold">{t('schedules.days')}</h4>
      <div className="space-y-1">{WEEK.map((w) => { const x = day(w); return (
        <div key={w} className={`flex flex-wrap items-center gap-2 rounded border px-2 py-1 text-sm ${x ? '' : 'bg-slate-50 text-slate-400'}`}>
          <label className="flex w-28 items-center gap-2"><input type="checkbox" checked={!!x} onChange={(e) => setDay(w, e.target.checked ? {} : null)} />{t(`day.${w}`)}</label>
          {x && <>
            <Input type="time" className="w-28" value={x.start} onChange={(e) => setDay(w, { start: e.target.value })} />–<Input type="time" className="w-28" value={x.end} onChange={(e) => setDay(w, { end: e.target.value })} />
            <span className="text-xs text-slate-500">{t('schedules.break')}:</span>
            {(x.breaks ?? []).map((b, i) => <span key={i} className="flex items-center gap-1">
              <Input type="time" className="w-28" value={b.start} onChange={(e) => setDay(w, { breaks: x.breaks!.map((y, j) => (j === i ? { ...y, start: e.target.value } : y)) })} />–
              <Input type="time" className="w-28" value={b.end} onChange={(e) => setDay(w, { breaks: x.breaks!.map((y, j) => (j === i ? { ...y, end: e.target.value } : y)) })} />
              <button className="text-red-600" onClick={() => setDay(w, { breaks: x.breaks!.filter((_, j) => j !== i) })}>✕</button></span>)}
            <Button size="sm" variant="ghost" onClick={() => setDay(w, { breaks: [...(x.breaks ?? []), { start: '13:00', end: '13:30' }] })}>+</Button>
          </>}
        </div>); })}</div>
      {initial.id && <div className="mt-3"><Field label={t('reason')} hint={t('schedules.reasonHint')}><Input value={d.changeReason ?? ''} onChange={(e) => setD({ ...d, changeReason: e.target.value })} /></Field></div>}
      {full?.versions?.length > 0 && <Card className="mt-3" title={t('areas.versions')}>
        <DataTable rows={full.versions.map((v: any) => ({ id: String(v.version), ...v }))} columns={[
          { key: 'v', header: '#', render: (v: any) => `v${v.version}` }, { key: 'e', header: t('schedules.effective'), render: (v: any) => <span className="num text-xs">{String(v.effectiveStart).slice(0, 10)} → {v.effectiveEnd ? String(v.effectiveEnd).slice(0, 10) : '∞'}</span> },
          { key: 'r', header: t('reason'), render: (v: any) => v.changeReason ?? '—' }, { key: 'b', header: t('audit.actor'), render: (v: any) => v.createdByName ?? '—' }, { key: 'c', header: t('time'), render: (v: any) => fmtDate(v.createdAt) },
        ]} />
      </Card>}
    </Modal>
  );
}

function Calendar() {
  const { t, n } = useI18n();
  const [from, setFrom] = useState(todayCairo());
  const to = addDays(from, 13);
  const { data, error } = useFetch<any[]>(`/schedules/calendar${qs({ from, to })}`);
  const dates = Array.from({ length: 14 }, (_, i) => addDays(from, i));
  return (
    <>
      <div className="mb-2 flex items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => setFrom(addDays(from, -7))}>‹</Button><Input type="date" className="w-44" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Button size="sm" variant="secondary" onClick={() => setFrom(addDays(from, 7))}>›</Button><span className="text-xs text-slate-500">{from} → {to} · Africa/Cairo</span>
      </div>
      <ErrorBox error={error} />
      <div className="overflow-auto rounded-xl border bg-white">
        <table className="min-w-full text-xs">
          <thead><tr className="bg-slate-50"><th className="sticky start-0 bg-slate-50 p-2 text-start">{t('coordinator')}</th>
            {dates.map((d) => <th key={d} className="p-2 text-center font-medium"><div>{t(`day.${new Date(`${d}T12:00:00Z`).getUTCDay()}`)}</div><div className="num text-slate-500">{d.slice(5)}</div></th>)}</tr></thead>
          <tbody>{(data ?? []).map((c) => <tr key={c.coordinatorId} className="border-t">
            <td className="sticky start-0 whitespace-nowrap bg-white p-2 font-medium">{n(c, 'coordinatorName')}</td>
            {c.days.map((d: any) => { const ex = d.exceptions?.[0]; return <td key={d.date} className={`p-1 text-center ${ex ? 'bg-amber-50' : d.windows.length ? 'bg-emerald-50' : 'bg-slate-50 text-slate-400'}`} title={ex?.reason ?? ''}>
              {ex ? <span className="text-amber-800">{t(`st.${ex.type}`)}</span> : d.windows.length ? d.windows.map((w: any, i: number) => <div key={i} className="num">{w.start}–{w.end}</div>) : '—'}</td>; })}
          </tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

function Exceptions() {
  const { t, n, fmtDate, err } = useI18n();
  const { can } = useAuth();
  const coords = useLookup<any>(LK.coordinators);
  const [range, setRange] = useState({ from: addDays(todayCairo(), -30), to: addDays(todayCairo(), 120) });
  const { data, error, reload } = useFetch<any[]>(`/schedule-exceptions${qs(range)}`);
  const [d, setD] = useState<any | null>(null);
  const save = () => api.post('/schedule-exceptions', { coordinatorId: d.coordinatorId || undefined, date: d.date, type: d.type, startTime: d.startTime || undefined, endTime: d.endTime || undefined, reason: d.reason })
    .then(() => { toast(t('saved')); setD(null); reload(); }).catch((e) => toast(err(e), 'err'));
  return (
    <>
      <div className="mb-2 flex flex-wrap items-end gap-2">
        <Input type="date" className="w-44" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /><Input type="date" className="w-44" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
        {can('schedules.manage') && <Button onClick={() => setD({ type: 'HOLIDAY', date: todayCairo() })}>{t('create')}</Button>}
      </div>
      <ErrorBox error={error} />
      <DataTable rows={data ?? []} columns={[
        { key: 'd', header: t('date'), render: (r: any) => <span className="num">{String(r.date).slice(0, 10)}</span> },
        { key: 't', header: t('status'), render: (r: any) => <Badge value={r.type === 'HOLIDAY' || r.type === 'DAY_OFF' ? 'WARNING' : 'INFO'} label={t(`st.${r.type}`)} /> },
        { key: 'c', header: t('coordinator'), render: (r: any) => (r.coordinatorId ? n(r, 'coordinatorName') : <b>{t('schedules.everyone')}</b>) },
        { key: 'h', header: t('visits.window'), render: (r: any) => (r.startTime ? `${r.startTime}–${r.endTime}` : '—') },
        { key: 'r', header: t('reason'), render: (r: any) => r.reason }, { key: 'cr', header: t('createdAt'), render: (r: any) => <span className="text-xs">{fmtDate(r.createdAt)}</span> },
        { key: 'x', header: '', render: (r: any) => can('schedules.manage') && <Button size="sm" variant="ghost" onClick={() => confirm(t('confirm')) && api.del(`/schedule-exceptions/${r.id}`).then(() => { toast(t('saved')); reload(); }).catch((e) => toast(err(e), 'err'))}>{t('delete')}</Button> },
      ]} />
      {d && <Modal open title={t('schedules.exceptions')} onClose={() => setD(null)} footer={<><Button variant="secondary" onClick={() => setD(null)}>{t('cancel')}</Button><Button disabled={!d.date || !d.reason || d.reason.length < 3 || (['CUSTOM_HOURS', 'APPROVED_EXCEPTION'].includes(d.type) && (!d.startTime || !d.endTime))} onClick={save}>{t('save')}</Button></>}>
        <div className="grid gap-2 md:grid-cols-2">
          <Field label={t('date')}><Input type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} /></Field>
          <Field label={t('status')}><Select value={d.type} onChange={(e) => setD({ ...d, type: e.target.value })} options={['HOLIDAY', 'DAY_OFF', 'CUSTOM_HOURS', 'APPROVED_EXCEPTION'].map((x) => ({ value: x, label: t(`st.${x}`) }))} /></Field>
          <Field label={t('coordinator')} hint={t('schedules.everyoneHint')}><Select value={d.coordinatorId ?? ''} onChange={(e) => setD({ ...d, coordinatorId: e.target.value })} placeholder={t('schedules.everyone')} options={coords.map((c) => ({ value: c.id, label: n(c, 'fullName') }))} /></Field>
          {['CUSTOM_HOURS', 'APPROVED_EXCEPTION'].includes(d.type) && <div className="grid grid-cols-2 gap-2"><Field label={t('from')}><Input type="time" value={d.startTime ?? ''} onChange={(e) => setD({ ...d, startTime: e.target.value })} /></Field><Field label={t('to')}><Input type="time" value={d.endTime ?? ''} onChange={(e) => setD({ ...d, endTime: e.target.value })} /></Field></div>}
          <div className="md:col-span-2"><Field label={t('reason')}><Input value={d.reason ?? ''} onChange={(e) => setD({ ...d, reason: e.target.value })} /></Field></div>
        </div>
      </Modal>}
    </>
  );
}
