'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Plus, RefreshCw, Shield } from 'lucide-react';
import { NPD_STAGES, ORG_ROLE_LABEL, ORG_ROLES, isAdmin, type Department, type OrgMember, type OrgRole, type Row } from '@lp/core';
import { useApp, useMutate, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { supabase } from '@/lib/supabase/client';
import { toast } from '@/lib/toast';
import { fmtDateTime, label } from '@/lib/format';
import { CrudModal } from '@/components/crud';
import { opts } from '@/components/form';
import { Badge, Card, Empty, PageHeader, Spinner, Tabs } from '@/components/ui';

type Tab = 'members' | 'invitations' | 'departments' | 'npd' | 'automations' | 'organization' | 'audit';
type Invitation = Row<'org_invitations'>;
type Automation = Row<'automations'>;
type Requirement = Row<'npd_stage_requirements'>;
type Template = Row<'npd_task_templates'>;

const AUTOMATIONS: Record<string, { title: string; how: string }> = {
  npd_approved_create_tasks: { title: 'Create stage tasks from templates', how: 'When an NPD project enters a stage, its configured task templates become tasks (database trigger).' },
  npd_stage_notify_next: { title: 'Notify team on stage change', how: 'Project team, departments and CC users are notified when a stage changes (database trigger).' },
  sample_notify_reviewers: { title: 'Notify reviewers of submitted samples', how: 'QA / R&D reviewers are notified when a sample is submitted (database trigger).' },
  task_overdue_notify: { title: 'Overdue task alerts', how: 'Daily job (pg_cron 05:15 UTC) notifies assignees of overdue work tasks.' },
  approval_escalation: { title: 'Escalate overdue approvals', how: 'Hourly job escalates overdue approval requests to managers and the direct manager.' },
  launch_checklist: { title: 'Launch checklist', how: 'Entering the launch stages creates the launch checklist (database trigger).' },
  forecast_refresh_planning: { title: 'Planning follows approved forecasts', how: 'Warehouse & procurement planning is recalculated live from approved forecasts; there is nothing to schedule. Purchase orders are never issued automatically.' },
  meeting_action_items: { title: 'Follow-up tasks from meeting action items', how: 'Each action item recorded in a work meeting becomes a task for the responsible person (database trigger).' },
};

/** Server-only data (audit log, automation runs): fetched online, re-fetched when `key` changes. */
function useOnline<T>(key: string, fetcher: () => Promise<T>) {
  const [res, setRes] = useState<{ key: string; data: T | null; err: string | null } | null>(null);
  const ref = useRef(fetcher);
  useEffect(() => { ref.current = fetcher; });
  const load = useCallback(async () => {
    try { const data = await ref.current(); setRes({ key, data, err: null }); } catch (e) { setRes({ key, data: null, err: (e as Error).message }); }
  }, [key]);
  useEffect(() => { void load(); }, [load]);
  const cur = res?.key === key ? res : null;
  return { data: cur?.data ?? null, err: cur?.err ?? null, reload: load };
}

export default function AdminPage() {
  const me = useMe();
  const { status } = useApp();
  const { update, create, remove } = useMutate();
  const members = useRows<OrgMember>('org_members');
  const invitations = useRows<Invitation>('org_invitations');
  const automations = useRows<Automation>('automations');
  const reqs = useRows<Requirement>('npd_stage_requirements');
  const templates = useRows<Template>('npd_task_templates');
  const [tab, setTab] = useState<Tab>('members');
  const [stage, setStage] = useState(1);
  const [invite, setInvite] = useState(false);
  const [dept, setDept] = useState<Department | 'new' | null>(null);
  const [req, setReq] = useState<Requirement | 'new' | null>(null);
  const [tpl, setTpl] = useState<Template | 'new' | null>(null);
  const [auditEntity, setAuditEntity] = useState('');
  const org = me.org;
  const runs = useOnline(`runs:${org?.id}:${tab}`, async () => {
    if (!org || tab !== 'automations') return null;
    const { data, error } = await supabase().from('automation_runs').select('*').eq('org_id', org.id).order('created_at', { ascending: false }).limit(100);
    if (error) throw error; return data;
  });
  const audit = useOnline(`audit:${org?.id}:${tab}:${auditEntity}`, async () => {
    if (!org || tab !== 'audit') return null;
    let q = supabase().from('audit_logs').select('*').eq('org_id', org.id).order('created_at', { ascending: false }).limit(200);
    if (auditEntity) q = q.eq('entity', auditEntity);
    const { data, error } = await q; if (error) throw error; return data;
  });

  if (me.loading) return <Spinner />;
  if (!org) return <Empty title="No organization" hint="Create or join an organization to manage work settings." />;
  if (!isAdmin(me.role)) return <Empty title="Administrators only" hint="Ask your organization owner or a manager for access." />;
  if (!members || !invitations || !automations || !reqs || !templates) return <Spinner />;
  const orgMembers = members.filter((m) => m.org_id === org.id).sort((a, b) => me.personName(a.user_id).localeCompare(me.personName(b.user_id)));
  const depts = me.departments;
  const deptName = (id: string | null) => depts.find((d) => d.id === id)?.name ?? '—';
  const isOwner = me.role === 'owner';
  const tabs: { id: Tab; label: string }[] = [{ id: 'members', label: 'Members & roles' }, { id: 'invitations', label: 'Invitations' }, { id: 'departments', label: 'Departments' }, { id: 'npd', label: 'NPD configuration' }, { id: 'automations', label: 'Automations' }, { id: 'organization', label: 'Organization' }, { id: 'audit', label: 'Audit log' }];

  return (
    <div>
      <PageHeader title="Administration" subtitle={`${org.name} · you are ${ORG_ROLE_LABEL[me.role as OrgRole]}. Administrators manage work data only — personal data of members is never visible here.`} />
      <Tabs className="mb-4" tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'members' && <Card><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm">
        <thead className="text-left text-xs text-muted"><tr><th className="py-1">Member</th><th>Role</th><th>Department</th><th>Direct manager</th><th>Status</th></tr></thead>
        <tbody>{orgMembers.map((m) => { const locked = m.role === 'owner' || m.user_id === me.user.id || (!isOwner && m.role === 'manager'); return (
          <tr key={m.id} className="border-t border-border"><td className="py-2"><div className="font-medium">{me.personName(m.user_id)}</div><div className="text-xs text-muted">{me.people.get(m.user_id)?.email}</div></td>
            <td><select className="input py-1" disabled={locked} value={m.role} onChange={(e) => update('org_members', m.id, { role: e.target.value })} aria-label="Role">
              {ORG_ROLES.filter((r) => r !== 'owner' || m.role === 'owner').filter((r) => isOwner || r !== 'manager' || m.role === 'manager').map((r) => <option key={r} value={r}>{ORG_ROLE_LABEL[r]}</option>)}</select></td>
            <td><select className="input py-1" value={m.department_id ?? ''} onChange={(e) => update('org_members', m.id, { department_id: e.target.value || null })} aria-label="Department"><option value="">—</option>{depts.filter((d) => d.is_active).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></td>
            <td><select className="input py-1" value={m.direct_manager_id ?? ''} onChange={(e) => update('org_members', m.id, { direct_manager_id: e.target.value || null })} aria-label="Direct manager"><option value="">—</option>{orgMembers.filter((x) => x.user_id !== m.user_id).map((x) => <option key={x.user_id} value={x.user_id}>{me.personName(x.user_id)}</option>)}</select></td>
            <td>{locked && m.role === 'owner' ? <Badge>Owner</Badge> : <select className="input py-1" disabled={m.user_id === me.user.id} value={m.status} onChange={(e) => update('org_members', m.id, { status: e.target.value })} aria-label="Status"><option value="active">Active</option><option value="suspended">Suspended</option></select>}</td></tr>); })}</tbody></table></div>
        <p className="mt-2 text-xs text-muted">Suspended members immediately lose access to all work data on the next sync. Only the owner can appoint managers.</p></Card>}

      {tab === 'invitations' && <Card actions={<button className="btn-primary" onClick={() => setInvite(true)}><Plus size={14} /> Invite</button>}>
        {!invitations.length ? <Empty title="No invitations" hint="Invite people by email. They sign up (or sign in) with that email and open the invitation link." /> : <ul className="divide-y divide-border">{[...invitations].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((i) => {
          const state = i.accepted_at ? 'accepted' : new Date(i.expires_at) < new Date() ? 'expired' : i.version === 0 ? 'syncing' : 'pending';
          const link = typeof window !== 'undefined' ? `${window.location.origin}/invite?token=${i.token}` : '';
          return <li key={i.id} className="flex flex-wrap items-center gap-2 py-2 text-sm"><div className="min-w-0 flex-1"><b>{i.email}</b><div className="text-xs text-muted">{ORG_ROLE_LABEL[i.role as OrgRole]} · {deptName(i.department_id)} · expires {fmtDateTime(i.expires_at)}</div></div>
            <Badge color={state === 'accepted' ? '#7FC8A9' : state === 'expired' ? '#E76F6F' : undefined}>{label(state)}</Badge>
            {state === 'pending' && <button className="btn-outline" onClick={async () => { await navigator.clipboard.writeText(link); toast.success('Invitation link copied'); }}><Copy size={13} /> Copy link</button>}
            {!i.accepted_at && <button className="btn-ghost text-coral" onClick={() => remove('org_invitations', i.id)}>Revoke</button>}</li>; })}</ul>}
        <p className="mt-2 text-xs text-muted">Share the link with the invitee directly (email delivery of invitations needs an email provider — see deployment guide). Links are single-use, tied to the invited email, and expire after 14 days.</p></Card>}

      {tab === 'departments' && <Card actions={<button className="btn-primary" onClick={() => setDept('new')}><Plus size={14} /> Department</button>}>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{[...depts].sort((a, b) => a.name.localeCompare(b.name)).map((d) => <button key={d.id} className="flex items-center gap-2 rounded-xl border border-border p-2 text-left text-sm hover:border-blue" onClick={() => setDept(d)}>
          <i className="h-3 w-3 rounded-full" style={{ background: d.color }} /><span className="flex-1">{d.name} <span className="text-muted">({d.code})</span></span>{!d.is_active && <Badge>Inactive</Badge>}
          <span className="text-xs text-muted">{orgMembers.filter((m) => m.department_id === d.id).length} people</span></button>)}</div></Card>}

      {tab === 'npd' && <div className="space-y-4">
        <Card><p className="text-sm">The ten NPD stages are fixed and cannot be renamed, reordered, removed or bypassed. You configure what each stage requires: approvals, documents and checklists (gate requirements), and the tasks created on entry.</p>
          <div className="mt-3 flex flex-wrap gap-1">{NPD_STAGES.map((s) => <button key={s.stage} className={stage === s.stage ? 'chip bg-text text-bg' : 'chip'} onClick={() => setStage(s.stage)}>{s.stage}. {s.name}</button>)}</div></Card>
        <Card title={`Gate requirements — stage ${stage}`} actions={<button className="btn-primary" onClick={() => setReq('new')}><Plus size={14} /> Requirement</button>}>
          {!reqs.filter((r) => r.stage === stage && r.org_id === org.id).length ? <p className="muted">No requirements — this stage can be advanced freely by project governors.</p> :
            <ul className="divide-y divide-border">{reqs.filter((r) => r.stage === stage && r.org_id === org.id).sort((a, b) => a.sort_order - b.sort_order).map((r) => <li key={r.id}><button className="flex w-full items-center gap-2 py-1.5 text-left text-sm" onClick={() => setReq(r)}>
              <Badge>{label(r.kind)}</Badge><span className="flex-1">{r.label} <span className="text-xs text-muted">{r.code}</span></span><span className="text-xs text-muted">{deptName(r.department_id)}</span>{r.is_mandatory ? <Badge color="#E76F6F">Mandatory</Badge> : <Badge>Optional</Badge>}</button></li>)}</ul>}</Card>
        <Card title={`Task templates — stage ${stage}`} actions={<button className="btn-primary" onClick={() => setTpl('new')}><Plus size={14} /> Template</button>}>
          {!templates.filter((t) => t.stage === stage && t.org_id === org.id).length ? <p className="muted">No templates.</p> :
            <ul className="divide-y divide-border">{templates.filter((t) => t.stage === stage && t.org_id === org.id).map((t) => <li key={t.id}><button className="flex w-full items-center gap-2 py-1.5 text-left text-sm" onClick={() => setTpl(t)}>
              <Badge>{label(t.kind)}</Badge><span className="flex-1">{t.title}</span><span className="text-xs text-muted">{deptName(t.department_id)} · due +{t.offset_days}d</span>{!t.is_active && <Badge>Inactive</Badge>}</button></li>)}</ul>}</Card>
      </div>}

      {tab === 'automations' && <div className="space-y-4">
        <Card><ul className="divide-y divide-border">{Object.entries(AUTOMATIONS).map(([kind, a]) => { const row = automations.find((x) => x.kind === kind && x.org_id === org.id); const always = kind === 'forecast_refresh_planning'; return (
          <li key={kind} className="flex items-start gap-3 py-2.5"><div className="flex-1"><div className="font-medium">{a.title}</div><div className="text-xs text-muted">{a.how}</div></div>
            {always ? <Badge>Always on</Badge> : <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={row ? row.is_enabled : true}
              onChange={(e) => (row ? update('automations', row.id, { is_enabled: e.target.checked }) : create('automations', { org_id: org.id, kind, is_enabled: e.target.checked, config: {} }))} />{(row ? row.is_enabled : true) ? 'On' : 'Off'}</label>}</li>); })}</ul></Card>
        <Card title="Execution history" actions={<button className="btn-ghost" disabled={!status.online} onClick={() => void runs.reload()} aria-label="Reload"><RefreshCw size={14} /></button>}>
          {!status.online ? <p className="muted">Available online.</p> : runs.err ? <p className="text-sm text-coral">{runs.err}</p> : !runs.data ? <Spinner /> : !runs.data.length ? <p className="muted">No runs yet.</p> :
            <table className="w-full text-sm"><thead className="text-left text-xs text-muted"><tr><th>When</th><th>Automation</th><th>Target</th><th>Result</th></tr></thead><tbody>{runs.data.map((r) => <tr key={r.id} className="border-t border-border">
              <td className="py-1">{fmtDateTime(r.created_at)}</td><td>{AUTOMATIONS[r.kind]?.title ?? label(r.kind)}</td><td className="text-muted">{label(r.entity_type)}</td><td><Badge color={r.status === 'success' ? '#7FC8A9' : r.status === 'failed' ? '#E76F6F' : undefined}>{r.status}</Badge></td></tr>)}</tbody></table>}</Card>
      </div>}

      {tab === 'organization' && <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">Organization name<input className="input" defaultValue={org.name} maxLength={120} disabled={!isOwner} onBlur={(e) => e.target.value.trim() && e.target.value !== org.name && update('organizations', org.id, { name: e.target.value.trim() })} /></label>
          <label className="label">NPD official start date rule<select className="input" disabled={!isOwner} value={org.npd_start_rule} onChange={(e) => update('organizations', org.id, { npd_start_rule: e.target.value })}>
            <option value="first_formal_presentation">First formal presentation (entering stage 4)</option><option value="approval_date">Project approval date</option><option value="manual">Set manually</option></select></label>
          <label className="label">R&amp;D meetings per week (default for new NPD projects)<input className="input" type="number" min={0} max={14} disabled={!isOwner} defaultValue={org.rnd_meetings_per_week}
            onBlur={(e) => { const n = Number(e.target.value); if (Number.isInteger(n) && n >= 0 && n <= 14 && n !== org.rnd_meetings_per_week) void update('organizations', org.id, { rnd_meetings_per_week: n }); }} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!isOwner} checked={org.allow_self_approval} onChange={(e) => update('organizations', org.id, { allow_self_approval: e.target.checked })} />
            <span>Allow people to approve their own approval requests <span className="block text-xs text-muted">Off by default. When off, the server refuses self-approval.</span></span></label>
        </div>
        {!isOwner && <p className="mt-3 text-xs text-muted"><Shield size={12} className="inline" /> Only the owner can change organization settings.</p>}</Card>}

      {tab === 'audit' && <Card actions={<div className="flex gap-2"><select className="input py-1" value={auditEntity} onChange={(e) => setAuditEntity(e.target.value)} aria-label="Entity">
        <option value="">All records</option>{['tasks', 'projects', 'npd_projects', 'npd_approval_requests', 'npd_approval_decisions', 'npd_formulations', 'npd_costings', 'npd_samples', 'npd_forecasts', 'org_members', 'attachments', 'organizations'].map((e) => <option key={e} value={e}>{label(e)}</option>)}</select>
        <button className="btn-ghost" disabled={!status.online} onClick={() => void audit.reload()} aria-label="Reload"><RefreshCw size={14} /></button></div>}>
        {!status.online ? <p className="muted">The audit log is read from the server and needs a connection.</p> : audit.err ? <p className="text-sm text-coral">{audit.err}</p> : !audit.data ? <Spinner /> : !audit.data.length ? <p className="muted">No entries.</p> :
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm"><thead className="text-left text-xs text-muted"><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Changes</th></tr></thead><tbody>{audit.data.map((a) => <tr key={a.id} className="border-t border-border align-top">
            <td className="whitespace-nowrap py-1">{fmtDateTime(a.created_at)}</td><td>{me.personName(a.actor_id)}</td><td>{label(a.action)}</td><td>{label(a.entity)}</td>
            <td className="max-w-md truncate text-xs text-muted" title={JSON.stringify(a.changes)}>{Object.keys((a.changes ?? {}) as object).slice(0, 8).join(', ')}</td></tr>)}</tbody></table></div>}
        <p className="mt-2 text-xs text-muted">Read-only. Audit entries are written by the database and cannot be edited or deleted by anyone through the app.</p></Card>}

      {invite && <CrudModal entity="org_invitations" title="invitation" value="new" onClose={() => setInvite(false)} defaults={{ role: 'team_member' }}
        fields={[{ name: 'email', label: 'Email', type: 'email', required: true }, { name: 'role', label: 'Role', type: 'select', required: true, options: ORG_ROLES.filter((r) => r !== 'owner' && (isOwner || r !== 'manager')).map((r) => ({ value: r, label: ORG_ROLE_LABEL[r] })) },
          { name: 'department_id', label: 'Department', type: 'select', options: depts.filter((d) => d.is_active).map((d) => ({ value: d.id, label: d.name })) }]}
        extraValidate={(v) => { const e = String(v.email ?? '').trim().toLowerCase(); return !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? { email: 'Enter a valid email' } : invitations.some((i) => i.email.toLowerCase() === e && !i.accepted_at) ? { email: 'Already invited' } : orgMembers.some((m) => me.people.get(m.user_id)?.email?.toLowerCase() === e) ? { email: 'Already a member' } : ({} as Record<string, string>); }}
        transform={(v) => ({ ...v, email: String(v.email).trim().toLowerCase(), org_id: org.id })} />}
      <CrudModal entity="departments" title="department" value={dept} onClose={() => setDept(null)} deletable={false} defaults={{ color: '#8EC5FF', is_active: true }}
        fields={[{ name: 'name', label: 'Name', type: 'text', required: true }, { name: 'code', label: 'Code', type: 'text', required: true, hint: 'Short code, e.g. MKT' }, { name: 'color', label: 'Colour', type: 'color', required: true }, { name: 'is_active', label: 'Active', type: 'checkbox', placeholder: 'Active' }]}
        extraValidate={(v) => (!/^[A-Z0-9_]{2,12}$/.test(String(v.code ?? '').toUpperCase()) ? { code: '2–12 letters/digits' } : depts.some((d) => d.code.toUpperCase() === String(v.code).toUpperCase() && (dept === 'new' || d.id !== dept?.id)) ? { code: 'Code already used' } : ({} as Record<string, string>))}
        transform={(v) => ({ ...v, code: String(v.code).toUpperCase(), org_id: org.id })} />
      <CrudModal entity="npd_stage_requirements" title="gate requirement" value={req} onClose={() => setReq(null)} defaults={{ stage, kind: 'approval', is_mandatory: true, sort_order: 99 }}
        fields={[{ name: 'label', label: 'Label', type: 'text', required: true, span: 2 }, { name: 'code', label: 'Code', type: 'text', required: true, hint: 'Unique per stage, e.g. QA_APPROVAL. For documents, upload files with this category.' },
          { name: 'kind', label: 'Type', type: 'select', required: true, options: opts(['approval', 'document', 'checklist']) }, { name: 'department_id', label: 'Responsible department', type: 'select', options: depts.map((d) => ({ value: d.id, label: d.name })) },
          { name: 'is_mandatory', label: 'Mandatory', type: 'checkbox', placeholder: 'Blocks the gate until satisfied' }, { name: 'sort_order', label: 'Order', type: 'int', min: 0 }]}
        transform={(v) => ({ ...v, stage, code: String(v.code).trim().toUpperCase().replace(/\s+/g, '_'), org_id: org.id })} />
      <CrudModal entity="npd_task_templates" title="task template" value={tpl} onClose={() => setTpl(null)} defaults={{ stage, kind: 'task', offset_days: 7, is_active: true }}
        fields={[{ name: 'title', label: 'Title', type: 'text', required: true, span: 2 }, { name: 'kind', label: 'Creates', type: 'select', required: true, options: [{ value: 'task', label: 'Task' }, { value: 'checklist', label: 'Checklist item' }] },
          { name: 'department_id', label: 'Department', type: 'select', options: depts.map((d) => ({ value: d.id, label: d.name })) }, { name: 'offset_days', label: 'Due after (days)', type: 'int', min: 0, max: 365, required: true },
          { name: 'is_active', label: 'Active', type: 'checkbox', placeholder: 'Active' }]}
        transform={(v) => ({ ...v, stage, org_id: org.id })} />
    </div>
  );
}
