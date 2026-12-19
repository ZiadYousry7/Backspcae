'use client';
import { useMemo, useState } from 'react';
import { BookOpen, Plus, Star } from 'lucide-react';
import { BOOK_STATUS_LABEL, BOOK_STATUSES, bookProgress, bookSchema, readingStats, today, type BookStatus, type Row } from '@lp/core';
import { useMutate, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate } from '@/lib/format';
import { exportCsv, table } from '@/lib/reports';
import { CrudModal } from '@/components/crud';
import { opts } from '@/components/form';
import { Badge, Card, Empty, Modal, PageHeader, Progress, Spinner, Stat, Tabs } from '@/components/ui';

type Book = Row<'books'>;
type Session = Row<'reading_sessions'>;
type Targets = { books_per_year?: number; pages_per_day?: number };

export default function ReadingPage() {
  const books = useRows<Book>('books');
  const sessions = useRows<Session>('reading_sessions');
  const { settings } = useMe();
  const { create, update } = useMutate();
  const [tab, setTab] = useState<BookStatus | 'all' | 'favorites'>('reading');
  const [edit, setEdit] = useState<Book | 'new' | null>(null);
  const [log, setLog] = useState<{ book: Book; pages: string; minutes: string; date: string; err?: string } | null>(null);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const t = today();
  const year = Number(t.slice(0, 4));
  const stats = useMemo(() => readingStats(books ?? [], sessions ?? [], year, t), [books, sessions, year, t]);
  if (!books || !sessions) return <Spinner />;
  const targets = (settings?.reading_targets ?? {}) as Targets;
  const list = books.filter((b) => tab === 'all' || (tab === 'favorites' ? b.is_favorite : b.status === tab)).sort((a, b) => a.title.localeCompare(b.title));

  const saveLog = async () => {
    if (!log) return;
    const pages = Number(log.pages), minutes = log.minutes ? Number(log.minutes) : null;
    if (!Number.isInteger(pages) || pages <= 0) return setLog({ ...log, err: 'Pages read must be a positive whole number' });
    const b = log.book;
    const next = b.total_pages ? Math.min(b.total_pages, b.current_page + pages) : b.current_page + pages;
    await create('reading_sessions', { book_id: b.id, session_date: log.date, pages_read: pages, minutes });
    const done = !!b.total_pages && next >= b.total_pages;
    await update('books', b.id, { current_page: next, status: done ? 'completed' : 'reading', started_on: b.started_on ?? log.date, completed_on: done ? log.date : b.completed_on });
    setLog(null);
  };
  return (
    <div>
      <PageHeader title="Reading & Bookshelf" actions={<><button className="btn-outline" onClick={() => setTargetsOpen(true)}>Targets</button>
        <button className="btn-outline" onClick={() => exportCsv('books', table('Books', books, [{ header: 'Title', value: (b) => b.title }, { header: 'Author', value: (b) => b.author }, { header: 'Status', value: (b) => b.status }, { header: 'Pages', value: (b) => b.total_pages }, { header: 'Current page', value: (b) => b.current_page }, { header: 'Rating', value: (b) => b.rating }, { header: 'Completed', value: (b) => b.completed_on }]))}>CSV</button>
        <button className="btn-primary" onClick={() => setEdit('new')}><Plus size={14} /> Book</button></>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label={`Books finished ${year}`} value={targets.books_per_year ? `${stats.booksCompletedYear} / ${targets.books_per_year}` : stats.booksCompletedYear} tone="green" />
        <Stat label={`Pages ${year}`} value={stats.pagesYear.toLocaleString()} tone="blue" />
        <Stat label="Pages today" value={targets.pages_per_day ? `${stats.pagesToday} / ${targets.pages_per_day}` : stats.pagesToday} tone="yellow" />
        <Stat label="Reading streak" value={`${stats.streak} days`} tone="coral" /><Stat label="Currently reading" value={stats.currentlyReading} tone="lavender" />
      </div>
      {targets.books_per_year ? <Progress value={(stats.booksCompletedYear / targets.books_per_year) * 100} className="mb-4" /> : null}
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[...BOOK_STATUSES.map((s) => ({ id: s, label: `${BOOK_STATUS_LABEL[s]} (${books.filter((b) => b.status === s).length})` })), { id: 'favorites' as const, label: 'Favorites' }, { id: 'all' as const, label: 'All' }]} />
      {!list.length ? <Empty title="No books here" action={<button className="btn-primary" onClick={() => setEdit('new')}>Add a book</button>} /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.map((b) => <Card key={b.id}>
          <button className="flex w-full gap-3 text-left" onClick={() => setEdit(b)}>
            <div className="flex h-20 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-2">{b.cover_url ? <img src={b.cover_url} alt="" className="h-full w-full object-cover" /> : <BookOpen size={20} className="text-muted" />}</div>
            <div className="min-w-0"><div className="font-semibold">{b.title}{b.is_favorite && <Star size={12} className="ml-1 inline fill-current text-amber" />}</div><div className="text-sm text-muted">{b.author}</div>
              {b.rating ? <div className="text-xs">{'★'.repeat(b.rating)}{'☆'.repeat(5 - b.rating)}</div> : null}
              {b.status === 'completed' && b.completed_on && <div className="text-xs text-muted">Finished {fmtDate(b.completed_on)}</div>}{b.version === 0 && <Badge>Pending sync</Badge>}</div></button>
          {b.status !== 'want_to_read' && <><Progress value={bookProgress(b)} className="mt-3" /><div className="mt-1 text-xs text-muted">{b.current_page}{b.total_pages ? ` / ${b.total_pages}` : ''} pages · {bookProgress(b)}%</div></>}
          {b.status !== 'completed' && <button className="btn-outline mt-3 w-full" onClick={() => setLog({ book: b, pages: '', minutes: '', date: t })}>Log reading</button>}
        </Card>)}</div>)}
      <CrudModal entity="books" title="book" schema={bookSchema} value={edit} onClose={() => setEdit(null)} wide defaults={{ status: 'want_to_read', current_page: 0, is_favorite: false }}
        fields={[{ name: 'title', label: 'Title', type: 'text', required: true, span: 2 }, { name: 'author', label: 'Author', type: 'text' }, { name: 'category', label: 'Category', type: 'text' },
          { name: 'status', label: 'Status', type: 'select', required: true, options: opts(BOOK_STATUSES, BOOK_STATUS_LABEL) }, { name: 'total_pages', label: 'Total pages', type: 'int', min: 1 },
          { name: 'current_page', label: 'Current page', type: 'int', min: 0, required: true }, { name: 'rating', label: 'Rating (1–5)', type: 'int', min: 1, max: 5 },
          { name: 'cover_url', label: 'Cover image URL', type: 'url' }, { name: 'isbn', label: 'ISBN', type: 'text' }, { name: 'shelf', label: 'Shelf', type: 'text' },
          { name: 'is_favorite', label: 'Favorite', type: 'checkbox', placeholder: 'Mark as favorite' }, { name: 'review', label: 'Notes / review', type: 'textarea', span: 2 }]}
        transform={(v) => ({ ...v, cover_url: v.cover_url || null, completed_on: v.status === 'completed' ? (v.completed_on ?? t) : null, current_page: v.status === 'completed' && v.total_pages ? v.total_pages : v.current_page })} />
      <Modal open={!!log} onClose={() => setLog(null)} title={log ? `Log reading — ${log.book.title}` : ''}>
        {log && <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <label className="label">Pages read<input className="input" type="number" min={1} value={log.pages} onChange={(e) => setLog({ ...log, pages: e.target.value, err: undefined })} autoFocus /></label>
            <label className="label">Minutes<input className="input" type="number" min={0} value={log.minutes} onChange={(e) => setLog({ ...log, minutes: e.target.value })} /></label>
            <label className="label">Date<input className="input" type="date" max={t} value={log.date} onChange={(e) => setLog({ ...log, date: e.target.value })} /></label>
          </div>
          {log.err && <p className="text-sm text-coral">{log.err}</p>}
          <div className="text-xs text-muted">Recent: {sessions.filter((s) => s.book_id === log.book.id).sort((a, b) => b.session_date.localeCompare(a.session_date)).slice(0, 5).map((s) => `${fmtDate(s.session_date, 'd MMM')}: ${s.pages_read}p`).join(' · ') || 'none'}</div>
          <div className="text-right"><button className="btn-primary" onClick={saveLog}>Save</button></div></div>}
      </Modal>
      {targetsOpen && settings && <CrudModal entity="user_settings" title="reading targets" value={{ id: settings.id, ...targets } as { id: string }} deletable={false} onClose={() => setTargetsOpen(false)}
        fields={[{ name: 'books_per_year', label: 'Books per year', type: 'int', min: 1 }, { name: 'pages_per_day', label: 'Pages per day', type: 'int', min: 1 }]}
        transform={(v) => ({ reading_targets: { books_per_year: v.books_per_year ?? undefined, pages_per_day: v.pages_per_day ?? undefined } })} />}
    </div>
  );
}
