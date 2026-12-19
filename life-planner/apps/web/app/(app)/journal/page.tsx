'use client';
import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { MOOD_COLOR, MOOD_LABEL, MOODS, journalSchema, today, type Mood, type Row } from '@lp/core';
import { useRows } from '@/lib/app-context';
import { fmtDate } from '@/lib/format';
import { exportPdf, table } from '@/lib/reports';
import { CrudModal } from '@/components/crud';
import { opts } from '@/components/form';
import { Badge, Empty, PageHeader, Spinner } from '@/components/ui';

type Entry = Row<'journal_entries'>;

export default function JournalPage() {
  const entries = useRows<Entry>('journal_entries');
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [edit, setEdit] = useState<Entry | 'new' | null>(null);
  const list = useMemo(() => (entries ?? []).filter((e) => {
    const hay = [e.title, e.body, e.highlights, e.challenges, e.reflections, ...e.gratitude, ...e.tags].join(' ').toLowerCase();
    return (!q || hay.includes(q.toLowerCase())) && (!tag || e.tags.includes(tag));
  }).sort((a, b) => b.entry_date.localeCompare(a.entry_date)), [entries, q, tag]);
  if (!entries) return <Spinner />;
  const tags = [...new Set(entries.flatMap((e) => e.tags))].sort();
  const todays = entries.find((e) => e.entry_date === today());
  return (
    <div>
      <PageHeader title="Journal" subtitle="Private — never visible to work collaborators or administrators."
        actions={<><button className="btn-outline" disabled={!list.length} onClick={() => void exportPdf('journal', 'Journal', [table('Entries', list, [{ header: 'Date', value: (e) => e.entry_date }, { header: 'Title', value: (e) => e.title }, { header: 'Mood', value: (e) => (e.mood ? MOOD_LABEL[e.mood as Mood] : '') }, { header: 'Entry', value: (e) => e.body }, { header: 'Gratitude', value: (e) => e.gratitude.join('; ') }])])}>PDF</button>
          <button className="btn-primary" onClick={() => setEdit(todays ?? 'new')}><Plus size={14} /> {todays ? "Today's entry" : 'New entry'}</button></>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <label className="relative flex-1"><Search size={14} className="absolute left-3 top-3 text-muted" /><input className="input pl-8" placeholder="Search entries" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        {tags.length > 0 && <select className="input w-40" value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Tag"><option value="">All tags</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>}
      </div>
      {!list.length ? <Empty title={entries.length ? 'No matching entries' : 'Start journaling'} hint="Write about your day, what you are grateful for, wins and challenges." /> : (
        <div className="space-y-3">{list.map((e) => <button key={e.id} onClick={() => setEdit(e)} className="card block w-full text-left hover:border-blue">
          <div className="flex items-center gap-2 text-xs text-muted">{fmtDate(e.entry_date, 'EEEE d MMM yyyy')}{e.mood && <Badge color={MOOD_COLOR[e.mood as Mood]}>{MOOD_LABEL[e.mood as Mood]}</Badge>}{e.tags.map((t) => <Badge key={t}>#{t}</Badge>)}</div>
          {e.title && <div className="mt-1 font-semibold">{e.title}</div>}
          <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm">{e.body}</p>
          {e.gratitude.length > 0 && <p className="mt-1 text-xs text-muted">🙏 {e.gratitude.join(' · ')}</p>}</button>)}</div>)}
      <CrudModal entity="journal_entries" title="journal entry" schema={journalSchema} value={edit} onClose={() => setEdit(null)} wide defaults={{ entry_date: today(), gratitude: [], tags: [] }}
        extraValidate={(v) => (edit === 'new' && entries.some((e) => e.entry_date === v.entry_date) ? { entry_date: 'An entry for this date exists — open it to edit' } : ({} as Record<string, string>))}
        fields={[{ name: 'entry_date', label: 'Date', type: 'date', required: true }, { name: 'mood', label: 'Mood', type: 'select', options: opts(MOODS, MOOD_LABEL) },
          { name: 'title', label: 'Title', type: 'text', span: 2 }, { name: 'body', label: 'Entry', type: 'textarea', rows: 8, span: 2 },
          { name: 'gratitude', label: 'Grateful for', type: 'tags', span: 2, hint: 'Comma separated' }, { name: 'highlights', label: 'Highlights', type: 'textarea' }, { name: 'challenges', label: 'Challenges', type: 'textarea' },
          { name: 'reflections', label: 'Reflections', type: 'textarea', span: 2 }, { name: 'tags', label: 'Tags', type: 'tags', span: 2 }]} />
    </div>
  );
}
