'use client';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import { SEARCH_SOURCES, searchRows, type SearchHit } from '@lp/core';
import { useApp } from '@/lib/app-context';
import { Badge, Empty, PageHeader, Spinner } from '@/components/ui';

function SearchView() {
  const params = useSearchParams();
  const router = useRouter();
  const { store, tick } = useApp();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [kind, setKind] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const ticks = SEARCH_SOURCES.map((s) => tick(s.entity)).join(',');
  useEffect(() => { ref.current?.focus(); }, []);
  useEffect(() => {
    let live = true;
    const h = setTimeout(async () => {
      if (q.trim().length < 2) { setHits(null); return; }
      const all = await Promise.all(SEARCH_SOURCES.map(async (s) => searchRows(s, await store.all(s.entity), q)));
      if (live) setHits(all.flat().sort((a, b) => b.score - a.score).slice(0, 200));
      router.replace(`/search?q=${encodeURIComponent(q)}`, { scroll: false });
    }, 150);
    return () => { live = false; clearTimeout(h); };
  }, [q, store, ticks, router]);
  const shown = useMemo(() => (hits ?? []).filter((h) => !kind || h.entity === kind), [hits, kind]);
  const counts = useMemo(() => (hits ?? []).reduce<Record<string, number>>((a, h) => ({ ...a, [h.entity]: (a[h.entity] ?? 0) + 1 }), {}), [hits]);
  return (
    <div>
      <PageHeader title="Search" subtitle="Searches everything stored on this device — works offline. Results only include records you are allowed to see." />
      <label className="relative mb-3 block"><Search size={16} className="absolute left-3 top-3 text-muted" />
        <input ref={ref} className="input pl-9 text-base" placeholder="Tasks, projects, NPD codes, books, journal…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" data-testid="search-input" /></label>
      {hits && hits.length > 0 && <div className="mb-3 flex flex-wrap gap-1.5">
        <button className={kind ? 'chip opacity-60' : 'chip'} onClick={() => setKind('')}>All ({hits.length})</button>
        {SEARCH_SOURCES.filter((s) => counts[s.entity]).map((s) => <button key={s.entity} className={kind === s.entity ? 'chip' : 'chip opacity-60'} onClick={() => setKind(s.entity)}>{s.label} ({counts[s.entity]})</button>)}</div>}
      {hits === null ? <p className="muted">Type at least 2 characters.</p> : !shown.length ? <Empty title="No results" hint="Try fewer or different words." /> : (
        <ul className="card divide-y divide-border p-0" data-testid="search-results">{shown.map((h) => <li key={`${h.entity}:${h.id}`}><Link href={h.href} className="flex items-start gap-3 px-4 py-2.5 hover:bg-surface-2">
          <Badge>{h.label}</Badge><div className="min-w-0"><div className="font-medium">{h.title}</div>{h.snippet && h.snippet !== h.title && <div className="truncate text-xs text-muted">{h.snippet}</div>}</div></Link></li>)}</ul>)}
    </div>
  );
}
export default function Page() { return <Suspense fallback={<Spinner />}><SearchView /></Suspense>; }
