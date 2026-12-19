'use client';
import { useMemo, useState } from 'react';
import { format, startOfWeek, subWeeks } from 'date-fns';
import { Plus } from 'lucide-react';
import { ACTIVITY_TYPES, activitySchema, activityTotals, personalRecords, today, toDateKey, weeklySeries, type Row } from '@lp/core';
import { useRows } from '@/lib/app-context';
import { fmtDate, label } from '@/lib/format';
import { exportCsv, table } from '@/lib/reports';
import { BarsChart } from '@/components/charts';
import { CrudModal } from '@/components/crud';
import { opts } from '@/components/form';
import { Badge, Card, Empty, PageHeader, Segmented, Spinner, Stat } from '@/components/ui';

type Activity = Row<'activities'>;
const km = (m: number | null) => (m ? `${(m / 1000).toFixed(2)} km` : '—');

export default function FitnessPage() {
  const list = useRows<Activity>('activities');
  const [range, setRange] = useState<'week' | 'month' | 'year'>('week');
  const [type, setType] = useState('');
  const [edit, setEdit] = useState<Activity | 'new' | null>(null);
  const t = today();
  const from = range === 'week' ? toDateKey(startOfWeek(new Date(), { weekStartsOn: 1 })) : range === 'month' ? `${t.slice(0, 7)}-01` : `${t.slice(0, 4)}-01-01`;
  const scoped = useMemo(() => (list ?? []).filter((a) => !type || a.activity_type === type), [list, type]);
  if (!list) return <Spinner />;
  const tot = activityTotals(scoped, from, t);
  const pr = personalRecords(list);
  const weeks = weeklySeries(scoped, toDateKey(subWeeks(new Date(), 11)), t).map((w) => ({ ...w, label: `W${w.week}` }));
  const recent = [...scoped].sort((a, b) => b.activity_date.localeCompare(a.activity_date)).slice(0, 50);
  const tb = table('Activities', [...scoped].sort((a, b) => b.activity_date.localeCompare(a.activity_date)), [
    { header: 'Date', value: (a) => a.activity_date }, { header: 'Type', value: (a) => a.activity_type }, { header: 'Minutes', value: (a) => a.duration_min },
    { header: 'Distance (m)', value: (a) => a.distance_m }, { header: 'Steps', value: (a) => a.steps }, { header: 'Calories', value: (a) => a.calories }, { header: 'Source', value: (a) => a.source }, { header: 'Notes', value: (a) => a.notes }]);
  return (
    <div>
      <PageHeader title="Fitness" subtitle="Manual activity log. Apple Health / Health Connect import is prepared in the data model (source field) but not connected — no GPS tracking is simulated."
        actions={<><button className="btn-outline" onClick={() => exportCsv('activities', tb)}>CSV</button><button className="btn-primary" onClick={() => setEdit('new')}><Plus size={14} /> Log activity</button></>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Segmented value={range} onChange={setRange} options={[{ id: 'week', label: 'This week' }, { id: 'month', label: 'This month' }, { id: 'year', label: 'This year' }]} />
        <select className="input w-36" value={type} onChange={(e) => setType(e.target.value)} aria-label="Activity type"><option value="">All types</option>{ACTIVITY_TYPES.map((x) => <option key={x} value={x}>{label(x)}</option>)}</select>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Sessions" value={tot.sessions} tone="blue" /><Stat label="Active minutes" value={tot.minutes} tone="green" />
        <Stat label="Distance" value={`${tot.distanceKm} km`} tone="lavender" /><Stat label="Steps" value={tot.steps.toLocaleString()} tone="yellow" /><Stat label="Calories" value={tot.calories.toLocaleString()} tone="coral" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Weekly active minutes (12 weeks)" className="lg:col-span-2">{weeks.length ? <BarsChart data={weeks} x="label" bars={[{ key: 'minutes', label: 'Minutes' }]} /> : <p className="muted">No activity yet.</p>}</Card>
        <Card title="Personal records">
          <dl className="space-y-1.5 text-sm">{[['Longest walk', km(pr.longestWalkM)], ['Longest run', km(pr.longestRunM)], ['Longest ride', km(pr.longestRideM)], ['Most steps', pr.mostSteps ? pr.mostSteps.toLocaleString() : '—'],
            ['Fastest run pace', pr.fastestRunPace ? `${Math.floor(pr.fastestRunPace)}:${String(Math.round((pr.fastestRunPace % 1) * 60)).padStart(2, '0')} /km` : '—']].map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>
        </Card>
      </div>
      <Card title="History" className="mt-4">
        {!recent.length ? <Empty title="No activities logged" action={<button className="btn-primary" onClick={() => setEdit('new')}>Log your first activity</button>} /> : (
          <ul className="divide-y divide-border">{recent.map((a) => <li key={a.id}><button className="flex w-full items-center gap-3 py-2 text-left text-sm" onClick={() => setEdit(a)}>
            <span className="w-20 text-muted">{fmtDate(a.activity_date, 'd MMM')}</span><b className="w-20">{label(a.activity_type)}</b><span>{a.duration_min} min</span><span className="text-muted">{km(a.distance_m)}</span>
            {a.steps ? <span className="text-muted">{a.steps.toLocaleString()} steps</span> : null}{a.source !== 'manual' && <Badge>{label(a.source)}</Badge>}{a.version === 0 && <Badge>Pending sync</Badge>}</button></li>)}</ul>)}
      </Card>
      <CrudModal entity="activities" title="activity" schema={activitySchema} value={edit} onClose={() => setEdit(null)} defaults={{ activity_type: 'walking', activity_date: today(), duration_min: 30 }}
        fields={[{ name: 'activity_type', label: 'Type', type: 'select', required: true, options: opts(ACTIVITY_TYPES) }, { name: 'activity_date', label: 'Date', type: 'date', required: true },
          { name: 'duration_min', label: 'Duration (minutes)', type: 'int', required: true, min: 1, max: 1440 }, { name: 'distance_m', label: 'Distance (metres)', type: 'int', min: 0, hint: 'e.g. 5000 = 5 km' },
          { name: 'steps', label: 'Steps', type: 'int', min: 0 }, { name: 'calories', label: 'Calories', type: 'int', min: 0 }, { name: 'notes', label: 'Notes', type: 'textarea', span: 2 }]}
        transform={(v, isNew) => (isNew ? { ...v, source: 'manual' } : v)} />
      <p className="mt-3 text-xs text-muted">Week starts Monday · {format(new Date(), 'PPP')}</p>
    </div>
  );
}
