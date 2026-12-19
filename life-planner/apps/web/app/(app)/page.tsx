'use client';
import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Settings2 } from 'lucide-react';
import { useMutate } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { DEFAULT_LAYOUT, WIDGETS, Widget, type WidgetId } from '@/components/dashboard';
import { NewTaskModal } from '@/components/tasks';
import { Modal, PageHeader, Spinner } from '@/components/ui';

type Layout = { id: WidgetId; hidden?: boolean }[];

function normalize(raw: unknown): Layout {
  const list = Array.isArray(raw) ? (raw as Layout).filter((x) => x && typeof x.id === 'string' && x.id in WIDGETS) : [];
  const seen = new Set(list.map((x) => x.id));
  return [...list, ...DEFAULT_LAYOUT.filter((id) => !seen.has(id)).map((id) => ({ id }))];
}

export default function DashboardPage() {
  const { settings, org, loading } = useMe();
  const { update } = useMutate();
  const [edit, setEdit] = useState<Layout | null>(null);
  const [add, setAdd] = useState(false);
  if (loading || !settings) return <Spinner />;
  const layout = normalize(settings.dashboard_layout).filter((w) => !WIDGETS[w.id].org || org);
  const move = (i: number, d: number) => { if (!edit) return; const n = [...edit]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x!); setEdit(n); };
  return (
    <div>
      <PageHeader title="Dashboard" actions={<><button className="btn-outline" onClick={() => setEdit(layout)}><Settings2 size={14} /> Customize</button><button className="btn-primary" onClick={() => setAdd(true)}><Plus size={14} /> Task</button></>} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{layout.filter((w) => !w.hidden).map((w) => <Widget key={w.id} id={w.id} />)}</div>
      <NewTaskModal open={add} onClose={() => setAdd(false)} workspace="personal" />
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Customize dashboard">
        {edit && <div className="space-y-1">{edit.map((w, i) => <div key={w.id} className="flex items-center gap-2 rounded-lg border border-border px-2 py-1.5 text-sm">
          <input type="checkbox" checked={!w.hidden} onChange={() => setEdit(edit.map((x) => (x.id === w.id ? { ...x, hidden: !x.hidden } : x)))} aria-label={`Show ${WIDGETS[w.id].title}`} />
          <span className="flex-1">{WIDGETS[w.id].title}</span>
          <button className="btn-ghost p-1" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp size={14} /></button>
          <button className="btn-ghost p-1" disabled={i === edit.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown size={14} /></button></div>)}
          <div className="flex justify-between pt-2"><button className="btn-ghost" onClick={() => setEdit(DEFAULT_LAYOUT.map((id) => ({ id })))}>Reset</button>
            <button className="btn-primary" onClick={async () => { await update('user_settings', settings.id, { dashboard_layout: edit }); setEdit(null); }}>Save</button></div></div>}
      </Modal>
    </div>
  );
}
