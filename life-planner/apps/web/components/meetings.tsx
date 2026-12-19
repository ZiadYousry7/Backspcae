'use client';
import { useState } from 'react';
import { addDays, addWeeks, startOfWeek } from 'date-fns';
import { meetingSchema, type Meeting, type NpdProject, type Project, type Row, type Task, TASK_STATUS_LABEL, statusColor } from '@lp/core';
import { useMutate, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { fmtDate, fmtDateTime, label } from '@/lib/format';
import { exportPdf, table } from '@/lib/reports';
import { EntityForm, type FieldSpec } from '@/components/form';
import { Comments, Attachments } from '@/components/collab';
import { Badge, Confirm, Modal, Tabs } from '@/components/ui';
import { toast } from '@/lib/toast';

type Participant = Row<'meeting_participants'>;
type ActionItem = Row<'meeting_action_items'>;

function meetingFields(ws: 'personal' | 'work', projects: Project[], npd: NpdProject[], isNew: boolean): FieldSpec[] {
  return [
    { name: 'title', label: 'Title', type: 'text', required: true, span: 2 },
    { name: 'starts_at', label: 'Starts', type: 'datetime', required: true },
    { name: 'ends_at', label: 'Ends', type: 'datetime' },
    { name: 'location', label: 'Location', type: 'text' },
    { name: 'online_link', label: 'Online meeting link', type: 'url', placeholder: 'https://…' },
    { name: 'project_id', label: 'Project', type: 'select', options: projects.filter((p) => p.workspace === ws).map((p) => ({ value: p.id, label: p.name })) },
    ...(ws === 'work' ? [{ name: 'npd_project_id', label: 'NPD project', type: 'select' as const, options: npd.map((p) => ({ value: p.id, label: p.project_code ? `${p.project_code} · ${p.name}` : p.name })) }] : []),
    { name: 'status', label: 'Status', type: 'select', required: true, options: ['scheduled', 'completed', 'cancelled'].map((s) => ({ value: s, label: label(s) })) },
    { name: 'agenda', label: 'Agenda', type: 'textarea' },
    ...(isNew ? [
      { name: 'repeat_days', label: 'Repeat weekly on', type: 'weekdays' as const, hint: 'Leave empty for a one-time meeting' },
      { name: 'repeat_weeks', label: 'For how many weeks', type: 'int' as const, min: 1, max: 52, showIf: (v: Record<string, unknown>) => Array.isArray(v.repeat_days) && (v.repeat_days as number[]).length > 0 },
    ] : [
      { name: 'notes', label: 'Minutes / notes', type: 'textarea' as const, rows: 5 },
      { name: 'decisions', label: 'Decisions', type: 'textarea' as const },
    ]),
  ];
}

function Participants({ m, editable }: { m: Meeting; editable: boolean }) {
  const rows = useRows<Participant>('meeting_participants');
  const { create, remove } = useMutate();
  const { orgMembers, personName } = useMe();
  const [pick, setPick] = useState(''); const [ext, setExt] = useState({ name: '', email: '' });
  const list = (rows ?? []).filter((p) => p.meeting_id === m.id);
  return (
    <div className="space-y-2 text-sm">
      {list.map((p) => <div key={p.id} className="flex items-center gap-2"><span className="flex-1">{p.user_id ? personName(p.user_id) : `${p.name ?? ''} ${p.email ? `<${p.email}>` : ''}`}</span>
        {editable && <button className="text-xs text-coral" onClick={() => void remove('meeting_participants', p.id)}>Remove</button>}</div>)}
      {!list.length && <p className="muted">No participants yet.</p>}
      {editable && <>
        {m.workspace === 'work' && <div className="flex gap-2"><select className="input" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Add colleague"><option value="">Add a colleague…</option>
          {orgMembers.filter((o) => !list.some((p) => p.user_id === o.user_id)).map((o) => <option key={o.user_id} value={o.user_id}>{personName(o.user_id)}</option>)}</select>
          <button className="btn-outline" disabled={!pick} onClick={() => { void create('meeting_participants', { meeting_id: m.id, user_id: pick }); setPick(''); }}>Add</button></div>}
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!ext.name.trim() && !ext.email.trim()) return; void create('meeting_participants', { meeting_id: m.id, name: ext.name.trim() || null, email: ext.email.trim() || null }); setExt({ name: '', email: '' }); }}>
          <input className="input flex-1" placeholder="External guest name" value={ext.name} onChange={(e) => setExt({ ...ext, name: e.target.value })} />
          <input className="input flex-1" type="email" placeholder="Email (optional)" value={ext.email} onChange={(e) => setExt({ ...ext, email: e.target.value })} />
          <button className="btn-outline">Add guest</button></form></>}
    </div>
  );
}

function ActionItems({ m, editable }: { m: Meeting; editable: boolean }) {
  const rows = useRows<ActionItem>('meeting_action_items');
  const tasks = useRows<Task>('tasks');
  const { create } = useMutate();
  const { orgMembers, personName, user } = useMe();
  const [f, setF] = useState({ title: '', responsible_id: m.workspace === 'work' ? user.id : '', due_date: '' });
  const list = (rows ?? []).filter((a) => a.meeting_id === m.id);
  return (
    <div className="space-y-2 text-sm">
      <p className="muted">Each action item becomes a follow-up task automatically once it reaches the server.</p>
      {list.map((a) => { const t = (tasks ?? []).find((x) => x.id === a.task_id); return (
        <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-2">
          <span className="flex-1 font-medium">{a.title}</span>
          {m.workspace === 'work' && <span className="text-xs text-muted">{personName(a.responsible_id)}</span>}
          <span className="text-xs text-muted">{fmtDate(a.due_date)}</span>
          {t ? <Badge color={statusColor[t.status]}>{TASK_STATUS_LABEL[t.status]}</Badge> : <span className="chip bg-yellow-soft">{a.version === 0 ? 'Pending sync' : 'Task created'}</span>}
        </div>); })}
      {editable && <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!f.title.trim()) return;
        void create('meeting_action_items', { meeting_id: m.id, title: f.title.trim(), responsible_id: f.responsible_id || null, due_date: f.due_date || null }); setF({ ...f, title: '' }); }}>
        <input className="input min-w-48 flex-1" placeholder="Action item" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        {m.workspace === 'work' && <select className="input w-44" value={f.responsible_id} onChange={(e) => setF({ ...f, responsible_id: e.target.value })} aria-label="Responsible"><option value="">Responsible…</option>
          {orgMembers.map((o) => <option key={o.user_id} value={o.user_id}>{personName(o.user_id)}</option>)}</select>}
        <input type="date" className="input w-40" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} aria-label="Due" />
        <button className="btn-outline">Add</button></form>}
    </div>
  );
}

export function MeetingDetail({ m, onClose }: { m: Meeting; onClose: () => void }) {
  const { update, remove } = useMutate();
  const projects = useRows<Project>('projects') ?? [];
  const npd = useRows<NpdProject>('npd_projects') ?? [];
  const parts = useRows<Participant>('meeting_participants') ?? [];
  const items = useRows<ActionItem>('meeting_action_items') ?? [];
  const { user, role, personName } = useMe();
  const [tab, setTab] = useState<'details' | 'people' | 'actions' | 'comments' | 'files'>('details');
  const editable = m.owner_id === user.id || role === 'owner' || role === 'manager';
  const pdf = () => exportPdf(`minutes-${m.title}`, `Minutes — ${m.title}`, [
    table('Participants', parts.filter((p) => p.meeting_id === m.id), [{ header: 'Name', value: (p) => (p.user_id ? personName(p.user_id) : p.name) }, { header: 'Email', value: (p) => p.email }]),
    table('Action items', items.filter((a) => a.meeting_id === m.id), [{ header: 'Action', value: (a) => a.title }, { header: 'Responsible', value: (a) => personName(a.responsible_id) }, { header: 'Due', value: (a) => a.due_date }]),
  ], [`When: ${fmtDateTime(m.starts_at)}${m.location ? ` · ${m.location}` : ''}`, `Agenda: ${m.agenda ?? '—'}`, `Decisions: ${m.decisions ?? '—'}`, `Notes: ${(m.notes ?? '—').slice(0, 400)}`]);
  return (
    <Modal open onClose={onClose} title={m.title} wide>
      <div className="mb-3 flex flex-wrap items-center gap-2"><Tabs tabs={[{ id: 'details', label: 'Details' }, { id: 'people', label: 'Participants' }, { id: 'actions', label: 'Action items' }, { id: 'comments', label: 'Comments' }, { id: 'files', label: 'Files' }]} value={tab} onChange={setTab} />
        <button className="btn-outline ml-auto" onClick={() => void pdf()}>Minutes PDF</button></div>
      {tab === 'details' && (editable
        ? <EntityForm key={m.version} fields={meetingFields(m.workspace, projects, npd, false)} schema={meetingSchema} initial={m}
            onSubmit={async (v) => { await update('meetings', m.id, v); onClose(); }}>{() => <div className="text-right"><Confirm message="Delete this meeting?" onConfirm={async () => { await remove('meetings', m.id); onClose(); }} /></div>}</EntityForm>
        : <div className="space-y-2 text-sm"><p>{fmtDateTime(m.starts_at)} {m.location && `· ${m.location}`}</p>{m.online_link && <a className="text-blue" href={m.online_link} target="_blank" rel="noopener noreferrer">Join link</a>}
            <p className="whitespace-pre-wrap"><b>Agenda:</b> {m.agenda ?? '—'}</p><p className="whitespace-pre-wrap"><b>Notes:</b> {m.notes ?? '—'}</p><p className="whitespace-pre-wrap"><b>Decisions:</b> {m.decisions ?? '—'}</p></div>)}
      {tab === 'people' && <Participants m={m} editable={editable} />}
      {tab === 'actions' && <ActionItems m={m} editable={editable || parts.some((p) => p.meeting_id === m.id && p.user_id === user.id)} />}
      {tab === 'comments' && <Comments entityType="meeting" entityId={m.id} orgId={m.org_id} />}
      {tab === 'files' && <Attachments entityType="meeting" entityId={m.id} orgId={m.org_id} />}
    </Modal>
  );
}

export function NewMeetingModal({ open, onClose, workspace, defaults, participants = [] }: { open: boolean; onClose: () => void; workspace: 'personal' | 'work'; defaults?: Partial<Meeting> & { repeat_days?: number[]; repeat_weeks?: number }; participants?: string[] }) {
  const { create } = useMutate();
  const projects = useRows<Project>('projects') ?? [];
  const npd = useRows<NpdProject>('npd_projects') ?? [];
  const { org } = useMe();
  if (!open) return null;
  return (
    <Modal open onClose={onClose} title={workspace === 'work' ? 'New work meeting' : 'New personal meeting'} wide>
      <EntityForm fields={meetingFields(workspace, projects, npd, true)} schema={meetingSchema}
        initial={{ workspace, org_id: workspace === 'work' ? org?.id : null, status: 'scheduled', repeat_days: [], repeat_weeks: 4, ...defaults }}
        onSubmit={async (v) => {
          const { repeat_days, repeat_weeks, ...base } = v as Record<string, unknown> & { repeat_days?: number[]; repeat_weeks?: number };
          const values = { ...base, workspace, org_id: workspace === 'work' ? org?.id : null };
          const days = repeat_days ?? [];
          const addPeople = async (meetingId: string) => { for (const u of participants) await create('meeting_participants', { meeting_id: meetingId, user_id: u }); };
          if (!days.length) { const m = await create('meetings', values); await addPeople(m.id); onClose(); return; }
          const start = new Date(String(base.starts_at)); const dur = base.ends_at ? new Date(String(base.ends_at)).getTime() - start.getTime() : 3600_000;
          const series = crypto.randomUUID(); let n = 0;
          for (let w = 0; w < (repeat_weeks ?? 4); w++) for (const d of days) {
            const day = addDays(addWeeks(startOfWeek(start), w), d); day.setHours(start.getHours(), start.getMinutes(), 0, 0);
            if (day < start) continue;
            const m = await create('meetings', { ...values, starts_at: day.toISOString(), ends_at: new Date(day.getTime() + dur).toISOString(), series_key: series }); await addPeople(m.id); n++;
          }
          toast.success(`${n} meetings scheduled`); onClose();
        }} onCancel={onClose} />
    </Modal>
  );
}

