'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { DATE_TYPES, importantDateSchema, today, upcomingDates, type Row } from '@lp/core';
import { useRows } from '@/lib/app-context';
import { fmtDate, label } from '@/lib/format';
import { CrudModal } from '@/components/crud';
import { opts } from '@/components/form';
import { Badge, Card, Empty, PageHeader, Spinner, Stat } from '@/components/ui';

type ImportantDate = Row<'important_dates'>;
const ICON: Record<string, string> = { birthday: '🎂', anniversary: '💍', wedding: '💒', family: '👨‍👩‍👧', personal: '⭐', custom: '📌' };

export default function OccasionsPage() {
  const list = useRows<ImportantDate>('important_dates');
  const [edit, setEdit] = useState<ImportantDate | 'new' | null>(null);
  const [type, setType] = useState('');
  if (!list) return <Spinner />;
  const t = today();
  const up = upcomingDates(list, t, 366).filter((x) => !type || x.item.date_type === type);
  return (
    <div>
      <PageHeader title="Birthdays & important dates" subtitle="Reminders arrive in Notifications on the days you choose (server job, works even when no device is open)." actions={<button className="btn-primary" onClick={() => setEdit('new')}><Plus size={14} /> Add date</button>} />
      <div className="mb-4 grid grid-cols-3 gap-3">
        <Stat label="Today" value={up.filter((x) => x.daysUntil === 0).length} tone="coral" /><Stat label="Next 7 days" value={up.filter((x) => x.daysUntil <= 7).length} tone="yellow" /><Stat label="Next 30 days" value={up.filter((x) => x.daysUntil <= 30).length} tone="blue" />
      </div>
      <select className="input mb-3 w-40" value={type} onChange={(e) => setType(e.target.value)} aria-label="Type"><option value="">All types</option>{DATE_TYPES.map((d) => <option key={d} value={d}>{label(d)}</option>)}</select>
      {!up.length ? <Empty title="No dates yet" hint="Add birthdays, anniversaries and other dates you never want to miss." /> : (
        <Card><ul className="divide-y divide-border">{up.map(({ item, next, daysUntil, turning }) => <li key={item.id}><button className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => setEdit(item)}>
          <span className="text-xl">{ICON[item.date_type] ?? '📌'}</span>
          <div className="min-w-0 flex-1"><div className="font-medium">{item.name}{turning != null && turning > 0 && <span className="text-muted"> · turns {turning}</span>}</div>
            <div className="text-xs text-muted">{label(item.date_type)}{item.relationship ? ` · ${item.relationship}` : ''} · {fmtDate(next, 'EEE d MMM yyyy')}</div></div>
          <Badge color={daysUntil === 0 ? '#E76F6F' : daysUntil <= 7 ? '#F4A261' : undefined}>{daysUntil === 0 ? 'Today' : daysUntil === 1 ? 'Tomorrow' : `in ${daysUntil} days`}</Badge></button></li>)}</ul></Card>)}
      <CrudModal entity="important_dates" title="date" schema={importantDateSchema} value={edit} onClose={() => setEdit(null)} defaults={{ date_type: 'birthday', year_known: true, reminder_days: [7, 1, 0], event_date: t }}
        fields={[{ name: 'name', label: 'Name', type: 'text', required: true }, { name: 'date_type', label: 'Type', type: 'select', required: true, options: opts(DATE_TYPES) },
          { name: 'event_date', label: 'Date', type: 'date', required: true }, { name: 'year_known', label: 'Year is known', type: 'checkbox', placeholder: 'Show age / years' },
          { name: 'relationship', label: 'Relationship', type: 'text' }, { name: 'reminder_days', label: 'Remind days before (comma separated)', type: 'tags', hint: 'e.g. 7, 1, 0' },
          { name: 'notes', label: 'Notes / gift ideas', type: 'textarea', span: 2 }]}
        transform={(v) => ({ ...v, reminder_days: [...new Set(((v.reminder_days as unknown[]) ?? []).map((x) => Number(x)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 60))].sort((a, b) => b - a) })} />
    </div>
  );
}
