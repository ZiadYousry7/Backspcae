'use client';
import { useState } from 'react';
import { DataTable, Pager, useFetch, usePaged } from '@/components/DataTable';
import { Badge, Button, Card, ErrorBox, Field, Input, Modal, PageHeader, Select, toast, useReasonPrompt } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { invalidateLookups, LK, useLookup } from '@/lib/lookups';

const TYPES = ['COORDINATOR', 'SUPERVISOR', 'ADMIN'];

export default function Users() {
  const { t, n, fmtDate } = useI18n();
  const { can } = useAuth();
  const areas = useLookup<any>(LK.areas);
  const p = usePaged<any>('/users');
  const f = p.filters as Record<string, string>;
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [secret, setSecret] = useState<{ user: string; pw: string } | null>(null);
  return (
    <div>
      <PageHeader title={t('nav.users')} actions={can('users.create') && <Button onClick={() => setCreating(true)}>{t('users.new')}</Button>} />
      <Card className="mb-3"><div className="grid gap-2 md:grid-cols-4">
        <Input placeholder={t('search')} value={f.search ?? ''} onChange={(e) => p.setFilter('search', e.target.value)} />
        <Select value={f.userType ?? ''} onChange={(e) => p.setFilter('userType', e.target.value)} placeholder={`${t('userType')}: ${t('all')}`} options={TYPES.map((x) => ({ value: x, label: t(`st.${x}`) }))} />
        <Select value={f.status ?? ''} onChange={(e) => p.setFilter('status', e.target.value)} placeholder={`${t('status')}: ${t('all')}`} options={['ACTIVE', 'DISABLED', 'LOCKED'].map((x) => ({ value: x, label: t(`st.${x}`) }))} />
        <Select value={f.areaId ?? ''} onChange={(e) => p.setFilter('areaId', e.target.value)} placeholder={`${t('area')}: ${t('all')}`} options={areas.map((a) => ({ value: a.id, label: n(a) }))} />
      </div></Card>
      <p.ErrorView />
      <DataTable rows={p.rows} loading={p.loading} onRowClick={(r) => setOpenId(r.id)} columns={[
        { key: 'e', header: t('employeeId'), render: (r: any) => <span className="num">{r.employeeId}</span> },
        { key: 'n', header: t('coordinator'), render: (r: any) => <span>{n(r, 'fullName')}<br /><span className="text-xs text-slate-500">{r.username}</span></span> },
        { key: 't', header: t('userType'), render: (r: any) => <Badge value={r.userType} label={t(`st.${r.userType}`)} /> },
        { key: 'a', header: t('areas'), render: (r: any) => (r.areas ?? []).map((a: any) => a.code).join(', ') || '—' },
        { key: 's', header: t('supervisor'), render: (r: any) => n(r, 'supervisorName') || '—' },
        { key: 'd', header: t('device'), render: (r: any) => r.device ? <span className="text-xs">{r.device.model} ({r.device.platform})</span> : '—' },
        { key: 'l', header: t('lastSeen'), render: (r: any) => <span className="text-xs">{fmtDate(r.lastLoginAt)}</span> },
        { key: 'st', header: t('status'), render: (r: any) => <Badge value={r.lockedUntil && new Date(r.lockedUntil) > new Date() ? 'LOCKED' : r.status} /> },
      ]} />
      <Pager meta={p.meta} onPage={p.setPage} />
      {creating && <CreateUser onClose={() => setCreating(false)} onDone={(r, username) => { setCreating(false); p.reload(); invalidateLookups(); if (r.temporaryPassword) setSecret({ user: username, pw: r.temporaryPassword }); }} />}
      {openId && <UserDetail id={openId} onClose={() => setOpenId(null)} onChanged={p.reload} onSecret={setSecret} />}
      <Modal open={!!secret} title={t('users.tempPassword')} onClose={() => setSecret(null)} footer={<Button onClick={() => setSecret(null)}>{t('close')}</Button>}>
        {secret && <div className="space-y-2 text-sm">
          <p>{secret.user}</p>
          <div className="flex items-center gap-2"><code dir="ltr" className="rounded bg-slate-100 px-3 py-2 text-base font-bold tracking-wider">{secret.pw}</code>
            <Button size="sm" variant="secondary" onClick={() => navigator.clipboard?.writeText(secret.pw).then(() => toast(t('saved')))}>⧉</Button></div>
          <p className="text-xs text-amber-700">⚠ {t('users.tempNote')}</p>
        </div>}
      </Modal>
    </div>
  );
}

function CreateUser({ onClose, onDone }: { onClose: () => void; onDone: (r: { id: string; temporaryPassword?: string }, username: string) => void }) {
  const { t, n, err } = useI18n();
  const areas = useLookup<any>(LK.areas), sups = useLookup<any>('/users/supervisors');
  const [d, setD] = useState<Record<string, string>>({ userType: 'COORDINATOR', preferredLanguage: 'ar' });
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const set = (k: string, v: string) => setD((x) => ({ ...x, [k]: v }));
  const submit = async () => {
    setBusy(true); setError(null);
    try {
      const body = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== ''));
      onDone(await api.post('/users', body), d.username);
    } catch (e) { setError(e); toast(err(e), 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal open title={t('users.new')} onClose={onClose} wide footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button busy={busy} onClick={submit}>{t('create')}</Button></>}>
      <ErrorBox error={error} />
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t('employeeId')}><Input value={d.employeeId ?? ''} onChange={(e) => set('employeeId', e.target.value)} /></Field>
        <Field label={t('username')}><Input dir="ltr" autoComplete="off" value={d.username ?? ''} onChange={(e) => set('username', e.target.value)} /></Field>
        <Field label={t('nameAr')}><Input value={d.fullNameAr ?? ''} onChange={(e) => set('fullNameAr', e.target.value)} /></Field>
        <Field label={t('nameEn')}><Input dir="ltr" value={d.fullNameEn ?? ''} onChange={(e) => set('fullNameEn', e.target.value)} /></Field>
        <Field label={t('email')}><Input dir="ltr" type="email" value={d.email ?? ''} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label={t('phone')}><Input dir="ltr" value={d.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label={t('userType')}><Select value={d.userType} onChange={(e) => set('userType', e.target.value)} options={TYPES.map((x) => ({ value: x, label: t(`st.${x}`) }))} /></Field>
        {d.userType === 'COORDINATOR' && <Field label={t('supervisor')}><Select value={d.supervisorId ?? ''} onChange={(e) => set('supervisorId', e.target.value)} placeholder="—" options={sups.map((s) => ({ value: s.id, label: n(s, 'fullName') }))} /></Field>}
        {d.userType !== 'ADMIN' && <Field label={t('area')}><Select value={d.areaId ?? ''} onChange={(e) => set('areaId', e.target.value)} placeholder="—" options={areas.map((a) => ({ value: a.id, label: `${a.code} · ${n(a)}` }))} /></Field>}
        <Field label={t('password')} hint={t('users.pwHint')}><Input type="password" autoComplete="new-password" value={d.password ?? ''} onChange={(e) => set('password', e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function UserDetail({ id, onClose, onChanged, onSecret }: { id: string; onClose: () => void; onChanged: () => void; onSecret: (s: { user: string; pw: string }) => void }) {
  const { t, n, fmtDate, err } = useI18n();
  const { can } = useAuth();
  const { data: u, error, reload } = useFetch<any>(`/users/${id}`);
  const { data: hist } = useFetch<any[]>(`/users/${id}/login-history`);
  const areas = useLookup<any>(LK.areas), sups = useLookup<any>('/users/supervisors');
  const [edit, setEdit] = useState<Record<string, any> | null>(null);
  const [assign, setAssign] = useState<{ areaId: string; additive: boolean }>({ areaId: '', additive: false });
  const reason = useReasonPrompt();
  const run = async (fn: () => Promise<any>, after?: (r: any) => void) => {
    try { const r = await fn(); toast(t('saved')); reload(); onChanged(); invalidateLookups(); after?.(r); } catch (e) { toast(err(e), 'err'); }
  };
  if (!u) return <Modal open title="…" onClose={onClose}><ErrorBox error={error} /></Modal>;
  const locked = u.lockedUntil && new Date(u.lockedUntil) > new Date();
  const active = (u.assignments ?? []).filter((a: any) => !a.effectiveTo);
  return (
    <Modal open wide title={`${n(u, 'fullName')} · ${u.employeeId}`} onClose={onClose}>
      {reason.node}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge value={locked ? 'LOCKED' : u.status} /><Badge value={u.userType} label={t(`st.${u.userType}`)} />
        {u.mustChangePassword && <Badge value="WARNING" label={t('users.mustChange')} />}
        <span className="text-xs text-slate-500">{u.username} · {(u.roles ?? []).map((r: any) => n(r)).join(', ')}</span>
        <div className="ms-auto flex flex-wrap gap-1">
          {can('users.update') && <Button size="sm" variant="secondary" onClick={() => setEdit({ fullNameAr: u.fullNameAr, fullNameEn: u.fullNameEn ?? '', email: u.email ?? '', phone: u.phone ?? '', supervisorId: u.supervisorId ?? '', preferredLanguage: u.preferredLanguage ?? 'ar' })}>{t('edit')}</Button>}
          {can('users.update') && locked && <Button size="sm" variant="secondary" onClick={() => run(() => api.post(`/users/${id}/unlock`))}>{t('users.unlock')}</Button>}
          {can('users.update') && <Button size="sm" variant="secondary" onClick={() => confirm(t('users.resetConfirm')) && run(() => api.post<any>(`/users/${id}/reset-password`, {}), (r) => r?.temporaryPassword && onSecret({ user: u.username, pw: r.temporaryPassword }))}>{t('users.resetPassword')}</Button>}
          {can('users.disable') && (u.status === 'DISABLED'
            ? <Button size="sm" onClick={() => run(() => api.post(`/users/${id}/enable`))}>{t('users.enable')}</Button>
            : <Button size="sm" variant="danger" onClick={async () => { const r = await reason.ask(t('users.disable')); if (r) run(() => api.post(`/users/${id}/disable`, { reason: r })); }}>{t('users.disable')}</Button>)}
        </div>
      </div>
      {edit && <Card className="mb-3" title={t('edit')} actions={<><Button size="sm" variant="secondary" onClick={() => setEdit(null)}>{t('cancel')}</Button><Button size="sm" onClick={() => run(() => api.patch(`/users/${id}`, { ...edit, supervisorId: edit.supervisorId || null, email: edit.email || undefined }), () => setEdit(null))}>{t('save')}</Button></>}>
        <div className="grid gap-2 md:grid-cols-3">
          <Field label={t('nameAr')}><Input value={edit.fullNameAr} onChange={(e) => setEdit({ ...edit, fullNameAr: e.target.value })} /></Field>
          <Field label={t('nameEn')}><Input value={edit.fullNameEn} onChange={(e) => setEdit({ ...edit, fullNameEn: e.target.value })} /></Field>
          <Field label={t('email')}><Input dir="ltr" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
          <Field label={t('phone')}><Input dir="ltr" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
          {u.userType === 'COORDINATOR' && <Field label={t('supervisor')}><Select value={edit.supervisorId} onChange={(e) => setEdit({ ...edit, supervisorId: e.target.value })} placeholder="—" options={sups.map((s) => ({ value: s.id, label: n(s, 'fullName') }))} /></Field>}
          <Field label={t('language')}><Select value={edit.preferredLanguage} onChange={(e) => setEdit({ ...edit, preferredLanguage: e.target.value })} options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} /></Field>
        </div>
      </Card>}
      <div className="grid gap-3 md:grid-cols-2">
        <Card title={t('areas')}>
          <ul className="mb-2 space-y-1 text-sm">{active.length ? active.map((a: any) => <li key={a.id} className="flex items-center justify-between gap-2">
            <span>{a.code} · {n(a)} <span className="text-xs text-slate-500">({t(`st.${a.role}`)} · {fmtDate(a.effectiveFrom)})</span></span>
            {can('areas.manage') && can('users.update') && <Button size="sm" variant="ghost" onClick={() => confirm(t('users.unassignConfirm')) && run(() => api.del(`/users/assignments/${a.id}`))}>✕</Button>}
          </li>) : <li className="text-slate-500">—</li>}</ul>
          {can('areas.manage') && can('users.update') && u.userType !== 'ADMIN' && <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-48 flex-1"><Select value={assign.areaId} onChange={(e) => setAssign({ ...assign, areaId: e.target.value })} placeholder={t('area')} options={areas.map((a) => ({ value: a.id, label: `${a.code} · ${n(a)}` }))} /></div>
            {u.userType === 'SUPERVISOR' && <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={assign.additive} onChange={(e) => setAssign({ ...assign, additive: e.target.checked })} />{t('users.additive')}</label>}
            <Button size="sm" disabled={!assign.areaId} onClick={() => run(() => api.post(`/users/${id}/areas`, { areaId: assign.areaId, role: u.userType === 'SUPERVISOR' ? 'SUPERVISOR' : 'COORDINATOR', additive: assign.additive }))}>{t('users.assignArea')}</Button>
          </div>}
          {u.userType === 'COORDINATOR' && <p className="mt-2 text-xs text-slate-500">{t('users.assignNote')}</p>}
        </Card>
        <Card title={t('nav.devices')}>
          <ul className="space-y-1 text-sm">{(u.devices ?? []).length ? u.devices.map((d: any) => <li key={d.id} className="flex items-center justify-between gap-2">
            <span>{d.model} · {d.platform} {d.osVersion} <span className="text-xs text-slate-500">v{d.appVersion} · {fmtDate(d.lastSeenAt)}</span></span><Badge value={d.status} /></li>) : <li className="text-slate-500">—</li>}</ul>
          {u.supervisor && <p className="mt-3 text-sm">{t('supervisor')}: {n(u.supervisor, 'fullName')}</p>}
        </Card>
      </div>
      <Card className="mt-3" title={t('users.loginHistory')}>
        <div className="max-h-64 overflow-auto">
          <DataTable rows={hist ?? []} columns={[
            { key: 'c', header: t('time'), render: (r: any) => <span className="whitespace-nowrap text-xs">{fmtDate(r.createdAt)}</span> },
            { key: 's', header: t('status'), render: (r: any) => <Badge value={r.success ? 'ACCEPTED' : 'REJECTED'} label={r.success ? '✓' : r.failureReason} /> },
            { key: 'cl', header: t('col.client'), render: (r: any) => t(`client.${r.client}`) },
            { key: 'ip', header: t('audit.ip'), render: (r: any) => <span className="num text-xs">{r.ip}</span> },
            { key: 'g', header: 'GPS', render: (r: any) => r.latitude ? <span className="num text-xs">{Number(r.latitude).toFixed(5)}, {Number(r.longitude).toFixed(5)} ±{Math.round(r.accuracyM ?? 0)}m</span> : '—' },
            { key: 'r', header: t('risk'), render: (r: any) => r.riskLevel ? <Badge value={r.riskLevel} /> : '—' },
          ]} />
        </div>
      </Card>
    </Modal>
  );
}
