'use client';
import { useState } from 'react';
import { useFetch } from '@/components/DataTable';
import { Button, Card, ErrorBox, Input, PageHeader, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface Setting { key: string; value: unknown; defaultValue: unknown; category: string; description: string; updatedAt: string | null }

export default function Settings() {
  const { t, tOr, fmtDate, err } = useI18n();
  const { data, error, reload } = useFetch<Setting[]>('/settings');
  const [draft, setDraft] = useState<Record<string, string>>({});
  if (!data) return <ErrorBox error={error} />;
  const cats = [...new Set(data.map((s) => s.category))];
  const parse = (s: Setting, raw: string): unknown => {
    if (typeof s.defaultValue === 'number') return Number(raw);
    if (typeof s.defaultValue === 'boolean') return raw === 'true';
    if (Array.isArray(s.defaultValue) || typeof s.defaultValue === 'object') return JSON.parse(raw);
    return raw;
  };
  const save = async (s: Setting) => {
    try { await api.put(`/settings/${encodeURIComponent(s.key)}`, { value: parse(s, draft[s.key]) }); toast(t('settings.changed')); const d = { ...draft }; delete d[s.key]; setDraft(d); reload(); }
    catch (e) { toast(e instanceof SyntaxError ? t('settings.invalidJson') : err(e), 'err'); }
  };
  const show = (v: unknown) => (typeof v === 'object' ? JSON.stringify(v) : String(v));
  const showDefault = (v: unknown) => (typeof v === 'boolean' ? t(v ? 'yes' : 'no') : show(v));
  return (
    <div>
      <PageHeader title={t('nav.settings')}><p className="text-xs text-slate-500">{t('settings.note')}</p></PageHeader>
      <div className="space-y-3">{cats.map((c) => <Card key={c} title={tOr(`group.${c}`, c)}>
        <div className="divide-y">{data.filter((s) => s.category === c).map((s) => { const dirty = draft[s.key] !== undefined; const cur = dirty ? draft[s.key] : show(s.value); return (
          <div key={s.key} className="grid items-center gap-2 py-2 md:grid-cols-12">
            <div className="md:col-span-6"><div className="text-sm font-medium">{tOr(`set.${s.key}`, s.key)}</div><div className="text-xs text-slate-500">{tOr(`setHelp.${s.key}`, s.description)}</div><div className="num text-[10px] text-slate-400" dir="ltr">{s.key}</div></div>
            <div className="md:col-span-3">{typeof s.defaultValue === 'boolean'
              ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cur === 'true'} onChange={(e) => setDraft({ ...draft, [s.key]: String(e.target.checked) })} />{cur === 'true' ? t('yes') : t('no')}</label>
              : <Input dir="ltr" type={typeof s.defaultValue === 'number' ? 'number' : 'text'} min={0} step="any" value={cur} onChange={(e) => setDraft({ ...draft, [s.key]: e.target.value })} />}</div>
            <div className="text-xs text-slate-500 md:col-span-2">{t('settings.default')}: <span className="num">{showDefault(s.defaultValue)}</span>{s.updatedAt && <><br />{fmtDate(s.updatedAt)}</>}</div>
            <div className="md:col-span-1">{dirty && <Button size="sm" onClick={() => save(s)}>{t('save')}</Button>}</div>
          </div>); })}</div>
      </Card>)}</div>
    </div>
  );
}
