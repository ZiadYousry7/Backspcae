'use client';
import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { Rejection, SyncLogEntry, SyncOp } from '@lp/core';
import { useApp } from '@/lib/app-context';
import { toast } from '@/lib/toast';
import { ago, fmtDateTime, label } from '@/lib/format';
import { Badge, Card, Empty, Modal, PageHeader, Stat } from '@/components/ui';

const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export default function SyncPage() {
  const { engine, status, syncNow, store } = useApp();
  const [ops, setOps] = useState<SyncOp[]>([]);
  const [log, setLog] = useState<SyncLogEntry[]>([]);
  const [rej, setRej] = useState<Rejection[]>([]);
  const [merge, setMerge] = useState<{ op: SyncOp; values: Record<string, string> } | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    void (async () => { const [o, l, r] = await Promise.all([store.ops(), engine.log(), engine.rejections()]); if (live) { setOps(o); setLog(l); setRej(r); } })();
    return () => { live = false; };
  }, [store, engine, status, n]);
  const conflicts = ops.filter((o) => o.status === 'conflict');
  const queued = ops.filter((o) => o.status !== 'conflict');
  const resolve = async (op: SyncOp, choice: Parameters<typeof engine.resolve>[1]) => {
    try { await engine.resolve(op.op_id, choice); toast.success('Resolved — syncing'); setMerge(null); setN((x) => x + 1); await syncNow(); } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <div>
      <PageHeader title="Sync center" subtitle="Your data is stored on this device first and synchronised when online. Conflicting changes are never silently overwritten."
        actions={<button className="btn-primary" disabled={!status.online || status.state === 'syncing'} onClick={() => void syncNow()}><RefreshCw size={14} className={status.state === 'syncing' ? 'animate-spin' : ''} /> Sync now</button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Connection" value={status.online ? 'Online' : 'Offline'} tone={status.online ? 'green' : 'coral'} />
        <Stat label="Pending changes" value={status.pending} tone="yellow" /><Stat label="Conflicts" value={status.conflicts} tone="coral" />
        <Stat label="Last sync" value={status.lastSyncAt ? ago(status.lastSyncAt) : 'Never'} tone="blue" hint={status.lastError ?? undefined} />
      </div>
      <Card title={`Conflicts (${conflicts.length})`} className="mb-4">
        {!conflicts.length ? <p className="muted">No conflicts.</p> : conflicts.map((op) => { const server = op.conflict!.server_row; return (
          <div key={op.op_id} className="mb-3 rounded-xl border border-coral p-3" data-testid="conflict">
            <div className="mb-2 text-sm"><b>{label(op.entity)}</b> · {String(server.title ?? server.name ?? op.entity_id)} · changed here {ago(op.local_ts)}, and by someone else on the server</div>
            <table className="w-full text-sm"><thead className="text-left text-xs text-muted"><tr><th>Field</th><th>Your value</th><th>Server value</th><th>Value you started from</th></tr></thead>
              <tbody>{op.conflict!.fields.map((f) => <tr key={f} className="border-t border-border"><td className="py-1 font-medium">{label(f)}</td><td>{show(op.patch[f])}</td><td>{show(server[f])}</td><td className="text-muted">{show(op.base?.[f])}</td></tr>)}</tbody></table>
            <div className="mt-2 flex flex-wrap gap-2">
              <button className="btn-outline" onClick={() => resolve(op, 'keep_server')}>Keep server version</button>
              <button className="btn-outline" onClick={() => resolve(op, 'keep_client')}>Keep my version</button>
              <button className="btn-outline" onClick={() => setMerge({ op, values: Object.fromEntries(Object.keys(op.patch).map((f) => [f, typeof op.patch[f] === 'object' ? JSON.stringify(op.patch[f]) : String(op.patch[f] ?? '')])) })}>Merge manually</button>
            </div></div>); })}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`Queue (${queued.length})`}>{!queued.length ? <p className="muted">Everything is synchronised.</p> : <ul className="space-y-1 text-sm">{queued.slice(0, 100).map((o) => <li key={o.op_id} className="flex justify-between gap-2">
          <span>{label(o.type)} {label(o.entity)}</span><span className="text-xs text-muted">{o.status === 'failed' ? <Badge color="#E76F6F">Retry #{o.attempts}: {o.last_error?.slice(0, 60)}</Badge> : label(o.status)} · {ago(o.local_ts)}</span></li>)}</ul>}</Card>
        <Card title="Rejected by server">{!rej.length ? <p className="muted">None. Changes the server refuses (e.g. permission or business-rule violations) are rolled back and listed here.</p> :
          <ul className="space-y-1.5 text-sm">{rej.map((r) => <li key={r.op_id}><b>{label(r.type)} {label(r.entity)}</b> — {r.message}<div className="text-xs text-muted">{fmtDateTime(r.at)}</div></li>)}</ul>}</Card>
      </div>
      <Card title="Sync history" className="mt-4">{!log.length ? <Empty title="No sync runs yet" /> : <table className="w-full text-sm"><thead className="text-left text-xs text-muted"><tr><th>When</th><th>Pushed</th><th>Applied</th><th>Pulled</th><th>Conflicts</th><th>Rejected</th><th>Time</th><th>Result</th></tr></thead>
        <tbody>{log.slice(0, 30).map((l, i) => <tr key={i} className="border-t border-border"><td className="py-1">{fmtDateTime(l.at)}</td><td>{l.pushed}</td><td>{l.applied}</td><td>{l.pulled}</td><td>{l.conflicts}</td><td>{l.rejected}</td><td>{l.ms} ms</td><td>{l.error ? <span className="text-coral">{l.error.slice(0, 60)}</span> : 'OK'}</td></tr>)}</tbody></table>}</Card>
      <Modal open={!!merge} onClose={() => setMerge(null)} title="Merge changes">
        {merge && <div className="space-y-2">{Object.keys(merge.values).map((f) => <label key={f} className="label">{label(f)} <span className="text-xs text-muted">(server: {show(merge.op.conflict!.server_row[f])})</span>
          <input className="input" value={merge.values[f]} onChange={(e) => setMerge({ ...merge, values: { ...merge.values, [f]: e.target.value } })} /></label>)}
          <div className="text-right"><button className="btn-primary" onClick={() => {
            const merged: Record<string, unknown> = {};
            for (const [f, v] of Object.entries(merge.values)) { const orig = merge.op.patch[f]; merged[f] = typeof orig === 'number' ? Number(v) : typeof orig === 'boolean' ? v === 'true' : orig !== null && typeof orig === 'object' ? JSON.parse(v || 'null') : v === '' ? null : v; }
            void resolve(merge.op, { merged });
          }}>Save merged version</button></div></div>}
      </Modal>
    </div>
  );
}
