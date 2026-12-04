'use client';
import { useState } from 'react';
import { Button, ErrorBox, Field, Modal, toast } from '@/components/ui';
import { api, download } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface Result { total: number; created: number; updated: number; errors: { row: number; errors: string[] }[]; dryRun: boolean }

/** Excel import: download template → validate (dry run, nothing saved) → import. Invalid files never partially import. */
export function ImportModal({ base, name, onClose, onDone }: { base: string; name: string; onClose: () => void; onDone: () => void }) {
  const { t, err } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const send = async (dryRun: boolean) => {
    if (!file) return;
    setBusy(true); setError(null);
    const fd = new FormData(); fd.append('file', file);
    try {
      const r = await api.post<Result>(`${base}/import?dryRun=${dryRun}`, fd); setRes(r);
      if (!dryRun && !r.errors.length) { toast(t('import.done', { c: String(r.created), u: String(r.updated) })); onDone(); }
    } catch (e) { setError(e); toast(err(e), 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal open title={`${t('import.title')} · ${name}`} onClose={onClose} footer={<>
      <Button variant="secondary" onClick={() => download(`${base}/import/template`, `${name}-template.xlsx`).catch((e) => toast(err(e), 'err'))}>{t('import.template')}</Button>
      <Button variant="secondary" busy={busy} disabled={!file} onClick={() => send(true)}>{t('import.dryRun')}</Button>
      <Button busy={busy} disabled={!file || !res?.dryRun || res.errors.length > 0} onClick={() => send(false)}>{t('import.run')}</Button></>}>
      <ErrorBox error={error} />
      <Field label=".xlsx" hint={t('import.hint')}><input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setRes(null); }} /></Field>
      {res && <div className="mt-3 text-sm">
        <p className={res.errors.length ? 'text-red-700' : 'text-emerald-700'}>{t('import.summary', { total: String(res.total), c: String(res.created), u: String(res.updated), e: String(res.errors.length) })}{res.dryRun ? ` · ${t('import.dryRun')}` : ''}</p>
        {res.errors.length > 0 && <ul className="mt-2 max-h-56 list-disc overflow-auto ps-5 text-xs text-red-700">{res.errors.map((e) => <li key={e.row}>{t('import.row')} {e.row}: {e.errors.join('; ')}</li>)}</ul>}
      </div>}
    </Modal>
  );
}
