'use client';
import { useState } from 'react';
import { useFetch } from '@/components/DataTable';
import { Badge, Button, ErrorBox, Field, Input, Modal, PageHeader, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { invalidateLookups } from '@/lib/lookups';

interface Role { id: string; code: string; nameAr: string; nameEn: string; isSystem: boolean; permissions: string[]; userCount: number }
interface Perm { code: string; module: string; description: string }

/** Permission matrix: every change is enforced and audited server-side; the UI only edits it. */
export default function Roles() {
  const { t, tOr, n, err } = useI18n();
  const { data, error, reload } = useFetch<{ roles: Role[]; permissions: Perm[] }>('/roles');
  const [draft, setDraft] = useState<Record<string, Set<string>>>({});
  const [creating, setCreating] = useState<any | null>(null);
  if (!data) return <ErrorBox error={error} />;
  const perms = (r: Role) => draft[r.id] ?? new Set(r.permissions);
  const toggle = (r: Role, p: string) => { const s = new Set(perms(r)); s.has(p) ? s.delete(p) : s.add(p); setDraft({ ...draft, [r.id]: s }); };
  const dirty = (r: Role) => draft[r.id] && (draft[r.id].size !== r.permissions.length || r.permissions.some((p) => !draft[r.id].has(p)));
  const save = (r: Role) => api.patch(`/roles/${r.id}`, { permissions: [...perms(r)] }).then(() => { toast(t('saved')); const d = { ...draft }; delete d[r.id]; setDraft(d); reload(); invalidateLookups(); }).catch((e) => toast(err(e), 'err'));
  const modules = [...new Set(data.permissions.map((p) => p.module))];
  return (
    <div>
      <PageHeader title={t('roles.matrix')} actions={<Button onClick={() => setCreating({ permissions: [] })}>{t('roles.new')}</Button>}><p className="text-xs text-slate-500">{t('roles.note')}</p></PageHeader>
      <div className="overflow-auto rounded-xl border bg-white">
        <table className="min-w-full text-xs">
          <thead className="sticky top-0 bg-slate-50"><tr><th className="p-2 text-start">{t('details')}</th>
            {data.roles.map((r) => <th key={r.id} className="p-2 text-center align-bottom"><div className="font-semibold">{n(r)}</div><div className="text-[10px] text-slate-500">{r.code} · {r.userCount} 👤</div>
              {dirty(r) ? <Button size="sm" className="mt-1" onClick={() => save(r)}>{t('save')}</Button> : !r.isSystem && <Button size="sm" variant="ghost" className="mt-1" onClick={() => confirm(t('confirm')) && api.del(`/roles/${r.id}`).then(() => { toast(t('saved')); reload(); }).catch((e) => toast(err(e), 'err'))}>{t('delete')}</Button>}</th>)}</tr></thead>
          <tbody>{modules.map((m) => [
            <tr key={m} className="bg-slate-100"><td colSpan={data.roles.length + 1} className="px-2 py-1 font-semibold text-slate-600">{tOr(`group.${m}`, m)}</td></tr>,
            ...data.permissions.filter((p) => p.module === m).map((p) => <tr key={p.code} className="border-t hover:bg-slate-50">
              <td className="p-2"><div className="font-medium">{tOr(`perm.${p.code}`, p.description)}</div><div className="num text-[10px] text-slate-400" dir="ltr">{p.code}</div></td>
              {data.roles.map((r) => <td key={r.id} className="p-2 text-center"><input type="checkbox" aria-label={`${r.code} ${p.code}`} checked={perms(r).has(p.code)} onChange={() => toggle(r, p.code)} /></td>)}
            </tr>),
          ])}</tbody>
        </table>
      </div>
      {creating && <Modal open title={t('roles.new')} onClose={() => setCreating(null)} footer={<><Button variant="secondary" onClick={() => setCreating(null)}>{t('cancel')}</Button>
        <Button disabled={!creating.code || !creating.nameAr || !creating.nameEn} onClick={() => api.post('/roles', creating).then(() => { toast(t('saved')); setCreating(null); reload(); invalidateLookups(); }).catch((e) => toast(err(e), 'err'))}>{t('create')}</Button></>}>
        <div className="grid gap-2 md:grid-cols-3">
          <Field label={t('code')}><Input dir="ltr" value={creating.code ?? ''} onChange={(e) => setCreating({ ...creating, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') })} /></Field>
          <Field label={t('nameAr')}><Input value={creating.nameAr ?? ''} onChange={(e) => setCreating({ ...creating, nameAr: e.target.value })} /></Field>
          <Field label={t('nameEn')}><Input dir="ltr" value={creating.nameEn ?? ''} onChange={(e) => setCreating({ ...creating, nameEn: e.target.value })} /></Field>
        </div>
        <div className="mt-3 grid max-h-72 gap-1 overflow-auto md:grid-cols-2">{data.permissions.map((p) => <label key={p.code} className="flex items-start gap-2 text-xs">
          <input type="checkbox" checked={creating.permissions.includes(p.code)} onChange={(e) => setCreating({ ...creating, permissions: e.target.checked ? [...creating.permissions, p.code] : creating.permissions.filter((x: string) => x !== p.code) })} />
          <span><span className="font-medium">{tOr(`perm.${p.code}`, p.description)}</span> <Badge value="INFO" label={tOr(`group.${p.module}`, p.module)} /><br /><span className="num text-[10px] text-slate-400" dir="ltr">{p.code}</span></span></label>)}</div>
      </Modal>}
    </div>
  );
}
