'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, Meta, qs } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Button, ErrorBox } from './ui';

export interface Column<T> { key: string; header: string; render?: (row: T) => React.ReactNode; className?: string }

export function DataTable<T extends { id?: string }>({ columns, rows, loading, onRowClick, empty }: { columns: Column<T>[]; rows: T[]; loading?: boolean; onRowClick?: (r: T) => void; empty?: string }) {
  const { t } = useI18n();
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50">
          <tr>{columns.map((c) => <th key={c.key} scope="col" className="whitespace-nowrap px-3 py-2.5 text-start text-xs font-semibold text-slate-600">{c.header}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {loading && !rows.length && <tr><td colSpan={columns.length} className="px-3 py-8 text-center text-slate-400">{t('loading')}</td></tr>}
          {!loading && !rows.length && <tr><td colSpan={columns.length} className="px-3 py-8 text-center text-slate-400">{empty ?? t('noData')}</td></tr>}
          {rows.map((r, i) => (
            <tr key={r.id ?? i} onClick={onRowClick ? () => onRowClick(r) : undefined} className={onRowClick ? 'cursor-pointer hover:bg-brand-50/60' : 'hover:bg-slate-50'}>
              {columns.map((c) => <td key={c.key} className={`px-3 py-2 align-top ${c.className ?? ''}`}>{c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? '—')}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({ meta, onPage }: { meta?: Meta; onPage: (p: number) => void }) {
  const { t, fmtNum } = useI18n();
  if (!meta) return null;
  const pages = Math.max(1, Math.ceil(meta.total / meta.pageSize));
  return (
    <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
      <span>{t('total')}: <b className="num">{fmtNum(meta.total)}</b></span>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>{t('prev')}</Button>
        <span className="num">{meta.page} / {pages}</span>
        <Button size="sm" variant="secondary" disabled={meta.page >= pages} onClick={() => onPage(meta.page + 1)}>{t('next')}</Button>
      </div>
    </div>
  );
}

/** Server-paginated list with filters. Re-fetches whenever filters / page change. */
export function usePaged<T>(path: string, initial: Record<string, unknown> = {}, pageSize = 25) {
  const [filters, setFilters] = useState<Record<string, unknown>>(initial);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<T[]>([]);
  const [meta, setMeta] = useState<Meta>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const seq = useRef(0);
  const load = useCallback(async () => {
    const my = ++seq.current;
    setLoading(true); setError(null);
    try {
      const r = await api.page<T>(`${path}${qs({ ...filters, page, pageSize })}`);
      if (my === seq.current) { setRows(r.data); setMeta(r.meta); }
    } catch (e) { if (my === seq.current) setError(e); } finally { if (my === seq.current) setLoading(false); }
  }, [path, filters, page, pageSize]);
  useEffect(() => { void load(); }, [load]);
  const setFilter = (k: string, v: unknown) => { setPage(1); setFilters((f) => ({ ...f, [k]: v })); };
  return { rows, meta, loading, error, filters, setFilter, setFilters: (f: Record<string, unknown>) => { setPage(1); setFilters(f); }, setPage, reload: load, ErrorView: () => <ErrorBox error={error} /> };
}

/** Simple (non-paginated) fetch hook. */
export function useFetch<T>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true); setError(null);
    try { setData(await api.get<T>(path)); } catch (e) { setError(e); } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  useEffect(() => { void load(); }, [load]);
  return { data, error, loading, reload: load, setData };
}
