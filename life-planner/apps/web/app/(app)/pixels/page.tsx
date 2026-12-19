'use client';
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MOOD_COLOR, MOOD_LABEL, MOODS, moodDistribution, monthlyMoodTrend, today, yearPixels, type Mood, type Row } from '@lp/core';
import { useRows } from '@/lib/app-context';
import { useSetMood } from '@/lib/mood';
import { fmtDate } from '@/lib/format';
import { LinesChart } from '@/components/charts';
import { Card, Modal, PageHeader, Spinner, Stat, cx } from '@/components/ui';

type MoodLog = Row<'mood_logs'>;
const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export default function PixelsPage() {
  const logs = useRows<MoodLog>('mood_logs');
  const setMood = useSetMood();
  const [year, setYear] = useState(Number(today().slice(0, 4)));
  const [pick, setPick] = useState<{ date: string; mood: Mood | null; note: string } | null>(null);
  if (!logs) return <Spinner />;
  const t = today();
  const pixels = yearPixels(logs, year);
  const byKey = new Map(pixels.map((p) => [p.date, p]));
  const dist = moodDistribution(logs, String(year));
  const trend = monthlyMoodTrend(logs, year).map((m) => ({ month: m.month.slice(5), average: m.average }));
  const key = (m: number, d: number) => `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return (
    <div>
      <PageHeader title="Year in Pixels" subtitle="One colour per day. Tap a day to log or change your mood."
        actions={<div className="flex items-center gap-1"><button className="btn-ghost" aria-label="Previous year" onClick={() => setYear(year - 1)}><ChevronLeft size={16} /></button><b className="w-12 text-center">{year}</b>
          <button className="btn-ghost" aria-label="Next year" onClick={() => setYear(year + 1)}><ChevronRight size={16} /></button></div>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Days logged" value={dist.logged} tone="blue" /><Stat label="Average (1–5)" value={dist.average ?? '—'} tone="green" />
        <Stat label="Excellent / good days" value={dist.counts.excellent + dist.counts.good} tone="yellow" /><Stat label="Bad days" value={dist.counts.bad + dist.counts.very_bad} tone="coral" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[auto_1fr]">
        <Card>
          <div className="overflow-x-auto"><table className="border-separate" style={{ borderSpacing: 3 }} data-testid="pixels-grid">
            <thead><tr><th />{MONTHS.map((m, i) => <th key={i} className="w-5 text-[10px] font-medium text-muted">{m}</th>)}</tr></thead>
            <tbody>{Array.from({ length: 31 }, (_, d) => <tr key={d}><td className="pr-1 text-right text-[10px] text-muted">{d + 1}</td>
              {MONTHS.map((_, m) => { const k = key(m, d + 1); const p = byKey.get(k); if (!p) return <td key={m} />; const future = k > t; return (
                <td key={m}><button disabled={future} title={`${fmtDate(k)}${p.mood ? ` · ${MOOD_LABEL[p.mood]}` : ''}${p.note ? ` — ${p.note}` : ''}`} aria-label={`${k} ${p.mood ?? 'not logged'}`}
                  onClick={() => setPick({ date: k, mood: p.mood, note: p.note ?? '' })}
                  className={cx('block h-5 w-5 rounded-[5px] border border-border transition hover:scale-110 disabled:opacity-30', k === t && 'ring-2 ring-text')}
                  style={{ background: p.mood ? MOOD_COLOR[p.mood] : 'var(--surface-2)' }} /></td>); })}</tr>)}</tbody>
          </table></div>
          <div className="mt-3 flex flex-wrap gap-3 text-xs">{MOODS.map((m) => <span key={m} className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded" style={{ background: MOOD_COLOR[m] }} />{MOOD_LABEL[m]} ({dist.counts[m]})</span>)}</div>
        </Card>
        <Card title="Monthly average mood"><LinesChart data={trend} x="month" lines={[{ key: 'average', label: 'Average' }]} domain={[1, 5]} /></Card>
      </div>
      <Modal open={!!pick} onClose={() => setPick(null)} title={pick ? fmtDate(pick.date, 'EEEE d MMMM yyyy') : ''}>
        {pick && <div className="space-y-3">
          <div className="grid grid-cols-5 gap-2">{MOODS.map((m) => <button key={m} onClick={() => setPick({ ...pick, mood: m })} className={cx('rounded-xl border-2 p-2 text-xs font-medium', pick.mood === m ? 'border-text' : 'border-transparent')} style={{ background: MOOD_COLOR[m] }}>{MOOD_LABEL[m]}</button>)}</div>
          <textarea className="input" rows={3} maxLength={500} placeholder="Note (optional)" value={pick.note} onChange={(e) => setPick({ ...pick, note: e.target.value })} />
          <div className="flex justify-between">
            <button className="btn-ghost" onClick={async () => { await setMood(pick.date, null, null); setPick(null); }}>Clear</button>
            <button className="btn-primary" disabled={!pick.mood} onClick={async () => { await setMood(pick.date, pick.mood, pick.note.trim() || null); setPick(null); }}>Save</button>
          </div></div>}
      </Modal>
    </div>
  );
}
