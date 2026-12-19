'use client';
import { useMemo, useState } from 'react';
import { Download, Paperclip, Upload } from 'lucide-react';
import type { Row } from '@lp/core';
import { useApp, useMutate, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { supabase } from '@/lib/supabase/client';
import { ago } from '@/lib/format';
import { toast } from '@/lib/toast';
import { Empty, cx } from './ui';

type EntityType = 'task' | 'project' | 'npd_project' | 'meeting' | 'npd_sample';
type Comment = Row<'comments'>;
type Attachment = Row<'attachments'>;

export function Comments({ entityType, entityId, orgId }: { entityType: EntityType; entityId: string; orgId?: string | null }) {
  const rows = useRows<Comment>('comments');
  const { create, remove } = useMutate();
  const { user, personName, orgMembers } = useMe();
  const [body, setBody] = useState('');
  const [mentions, setMentions] = useState<string[]>([]);
  const list = useMemo(() => (rows ?? []).filter((c) => c.entity_type === entityType && c.entity_id === entityId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at)), [rows, entityType, entityId]);
  const send = async () => {
    if (!body.trim()) return;
    await create('comments', { entity_type: entityType, entity_id: entityId, org_id: orgId ?? null, body: body.trim(), mentions });
    setBody(''); setMentions([]);
  };
  return (
    <div className="space-y-3">
      {list.length === 0 && <p className="muted">No comments yet.</p>}
      {list.map((c) => (
        <div key={c.id} className="rounded-xl bg-surface-2 p-3 text-sm">
          <div className="mb-1 flex items-center justify-between text-xs text-muted">
            <span><b className="text-text">{personName(c.owner_id)}</b> · {ago(c.created_at)}{c.version === 0 ? ' · pending sync' : ''}</span>
            {c.owner_id === user.id && <button className="text-coral" onClick={() => void remove('comments', c.id)}>Delete</button>}
          </div>
          <p className="whitespace-pre-wrap">{c.body}</p>
          {c.mentions.length > 0 && <p className="mt-1 text-xs text-muted">Mentioned: {c.mentions.map(personName).join(', ')}</p>}
        </div>
      ))}
      <div className="space-y-2">
        <textarea className="input" rows={2} placeholder="Write a comment…" value={body} onChange={(e) => setBody(e.target.value)} aria-label="Comment" />
        {orgId && orgMembers.length > 1 && (
          <div className="flex flex-wrap items-center gap-1 text-xs"><span className="text-muted">Mention:</span>
            {orgMembers.filter((m) => m.user_id !== user.id).map((m) => {
              const on = mentions.includes(m.user_id);
              return <button key={m.user_id} type="button" onClick={() => setMentions(on ? mentions.filter((x) => x !== m.user_id) : [...mentions, m.user_id])}
                className={cx('chip border', on ? 'border-blue bg-blue-soft' : 'border-border')}>@{personName(m.user_id)}</button>;
            })}
          </div>
        )}
        <div className="flex justify-end"><button className="btn-primary" onClick={() => void send()} disabled={!body.trim()}>Comment</button></div>
      </div>
    </div>
  );
}

const MAX_BYTES = 50 * 1024 * 1024;

/** Files upload directly to private storage (requires connection); metadata syncs like any record. */
export function Attachments({ entityType, entityId, orgId, category = 'general' }: { entityType: EntityType; entityId: string; orgId?: string | null; category?: string }) {
  const rows = useRows<Attachment>('attachments');
  const { create, remove } = useMutate();
  const { user, status } = { ...useApp() };
  const { personName } = useMe();
  const [busy, setBusy] = useState(false);
  const list = useMemo(() => (rows ?? []).filter((a) => a.entity_type === entityType && a.entity_id === entityId), [rows, entityType, entityId]);
  const current = list.filter((a) => !list.some((b) => b.supersedes_id === a.id)).sort((a, b) => b.created_at.localeCompare(a.created_at));

  const upload = async (file: File, supersedes?: Attachment) => {
    if (!status.online) return toast.error('Uploading files needs an internet connection.');
    if (file.size > MAX_BYTES) return toast.error('Files must be 50 MB or smaller.');
    setBusy(true);
    try {
      const id = crypto.randomUUID();
      const safe = file.name.replace(/[^\w.\- ]+/g, '_').slice(0, 120);
      const path = `${user.id}/${id}/${safe}`;
      const { error } = await supabase().storage.from('attachments').upload(path, file, { contentType: file.type || undefined, upsert: false });
      if (error) throw error;
      await create('attachments', {
        id, entity_type: entityType, entity_id: entityId, org_id: orgId ?? null, file_name: file.name, mime_type: file.type || null,
        size_bytes: file.size, storage_path: path, category, supersedes_id: supersedes?.id ?? null, version_no: (supersedes?.version_no ?? 0) + 1,
      });
      toast.success(supersedes ? 'New version uploaded' : 'File uploaded');
    } catch (e) { toast.error(`Upload failed: ${(e as Error).message}`); } finally { setBusy(false); }
  };
  const open = async (a: Attachment) => {
    const { data, error } = await supabase().storage.from('attachments').createSignedUrl(a.storage_path, 60);
    if (error || !data) return toast.error(error?.message ?? 'Could not open file (offline?)');
    window.open(data.signedUrl, '_blank', 'noopener');
  };
  const history = (a: Attachment): Attachment[] => { const prev = list.find((x) => x.id === a.supersedes_id); return prev ? [prev, ...history(prev)] : []; };

  return (
    <div className="space-y-2">
      {current.length === 0 && <Empty title="No files yet" hint="Upload documents, images or reports (max 50 MB)." />}
      {current.map((a) => (
        <div key={a.id} className="rounded-xl border border-border p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Paperclip size={14} className="text-muted" />
            <span className="font-medium">{a.file_name}</span>
            <span className="chip bg-surface-2">v{a.version_no}</span>{a.category !== 'general' && <span className="chip bg-lavender-soft">{a.category}</span>}
            <span className="text-xs text-muted">{a.size_bytes ? `${Math.ceil(a.size_bytes / 1024)} KB · ` : ''}{personName(a.owner_id)} · {ago(a.created_at)}</span>
            <div className="ml-auto flex gap-1">
              <button className="btn-ghost px-2 py-1" onClick={() => void open(a)} aria-label="Open"><Download size={14} /></button>
              <label className="btn-ghost cursor-pointer px-2 py-1 text-xs">New version<input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f, a); e.target.value = ''; }} /></label>
              {a.owner_id === user.id && <button className="btn-ghost px-2 py-1 text-xs text-coral" onClick={() => void remove('attachments', a.id)}>Remove</button>}
            </div>
          </div>
          {history(a).length > 0 && (
            <details className="mt-2 text-xs text-muted"><summary className="cursor-pointer">Version history ({history(a).length})</summary>
              {history(a).map((h) => <div key={h.id} className="mt-1 flex gap-2"><span>v{h.version_no}</span><span>{h.file_name}</span><span>{ago(h.created_at)}</span><button className="text-blue" onClick={() => void open(h)}>Open</button></div>)}
            </details>
          )}
        </div>
      ))}
      <label className={cx('btn-outline cursor-pointer', busy && 'opacity-60')}>
        <Upload size={14} /> {busy ? 'Uploading…' : 'Upload file'}
        <input type="file" className="hidden" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ''; }} />
      </label>
    </div>
  );
}
