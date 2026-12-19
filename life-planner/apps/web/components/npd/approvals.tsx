'use client';
import { useState } from 'react';
import { canDecide, decisionSchema, fieldErrors, npdStageName, type NpdApprovalDecision, type NpdApprovalRequest } from '@lp/core';
import { useMutate } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { ago, fmtDateTime, label } from '@/lib/format';
import { toast } from '@/lib/toast';
import { Badge, Modal, cx } from '../ui';
import { APPROVAL_COLOR } from './data';

export function useRequestApproval() {
  const { create } = useMutate();
  return async (r: { project_id: string; org_id: string; stage: number; subject_type: string; subject_id?: string | null; title: string;
    department_id?: string | null; approver_id?: string | null; requirement_id?: string | null; due_at?: string | null }) => {
    await create('npd_approval_requests', { status: 'pending', subject_id: null, department_id: null, approver_id: null, requirement_id: null, due_at: null, ...r });
    toast.success('Approval requested — approvers are notified once it syncs.');
  };
}

export function RequestApprovalButton({ onRequest, departments, people, defaultDept, label: text = 'Request approval', disabled }: {
  onRequest: (o: { department_id: string | null; approver_id: string | null; due_at: string | null }) => Promise<void>;
  departments: { id: string; name: string }[]; people: { value: string; label: string }[]; defaultDept?: string | null; label?: string; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ department_id: defaultDept ?? '', approver_id: '', due: '' });
  return (
    <>
      <button className="btn-outline text-xs" disabled={disabled} onClick={() => setOpen(true)}>{text}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={text}
        footer={<><button className="btn-outline" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn-primary" onClick={async () => { await onRequest({ department_id: f.department_id || null, approver_id: f.approver_id || null, due_at: f.due ? new Date(f.due + 'T17:00').toISOString() : null }); setOpen(false); }}>Send request</button></>}>
        <div className="space-y-3 text-sm">
          <div><label className="label" htmlFor="ap-dept">Approving department</label>
            <select id="ap-dept" className="input" value={f.department_id} onChange={(e) => setF({ ...f, department_id: e.target.value })}>
              <option value="">Management (owner / managers)</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
          <div><label className="label" htmlFor="ap-user">Specific approver (optional)</label>
            <select id="ap-user" className="input" value={f.approver_id} onChange={(e) => setF({ ...f, approver_id: e.target.value })}>
              <option value="">Any authorized approver</option>{people.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select></div>
          <div><label className="label" htmlFor="ap-due">Decision due</label><input id="ap-due" type="date" className="input" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></div>
          <p className="text-xs text-muted">Decisions are recorded permanently with the approver, time and reason. Overdue requests are escalated automatically.</p>
        </div>
      </Modal>
    </>
  );
}

function DecideModal({ req, onClose }: { req: NpdApprovalRequest; onClose: () => void }) {
  const { create } = useMutate();
  const [decision, setDecision] = useState<'approved' | 'rejected' | 'changes_requested'>('approved');
  const [comments, setComments] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const submit = async () => {
    const v = { request_id: req.id, decision, comments: comments.trim() || null };
    const r = decisionSchema.safeParse(v);
    if (!r.success) return setErr(Object.values(fieldErrors(r.error))[0] ?? 'Invalid');
    await create('npd_approval_decisions', { ...v, client_decided_at: new Date().toISOString(), evidence_attachment_ids: [] });
    toast.info('Decision recorded — Pending Synchronization until the server validates it.');
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={`Decide: ${req.title}`}
      footer={<><button className="btn-outline" onClick={onClose}>Cancel</button><button className={decision === 'approved' ? 'btn-primary' : 'btn-danger'} onClick={() => void submit()}>Record decision</button></>}>
      <div className="space-y-3 text-sm">
        <div className="flex gap-2">{(['approved', 'changes_requested', 'rejected'] as const).map((d) => (
          <button key={d} onClick={() => setDecision(d)} className={cx('chip border px-3 py-1.5', decision === d ? 'border-blue bg-blue-soft' : 'border-border')}>{label(d)}</button>))}</div>
        <textarea className="input" rows={3} placeholder={decision === 'approved' ? 'Comments (optional)' : 'Reason (required)'} value={comments} onChange={(e) => setComments(e.target.value)} aria-label="Comments" />
        {err && <p className="text-xs text-coral">{err}</p>}
        <p className="text-xs text-muted">Decisions are final and cannot be edited or deleted. An approval of a formulation or costing supersedes the previously approved version.</p>
      </div>
    </Modal>
  );
}

export function ApprovalList({ requests, decisions, projectName, compact }: { requests: NpdApprovalRequest[]; decisions: NpdApprovalDecision[]; projectName?: (id: string) => string; compact?: boolean }) {
  const me = useMe();
  const { update } = useMutate();
  const [deciding, setDeciding] = useState<NpdApprovalRequest | null>(null);
  if (!requests.length) return <p className="muted">No approval requests.</p>;
  return (
    <div className="space-y-2">
      {requests.map((r) => {
        const ds = decisions.filter((d) => d.request_id === r.id);
        const localPending = ds.some((d) => d.version === 0);
        const dept = me.departments.find((d) => d.id === r.department_id);
        const check = canDecide({ userId: me.user.id, role: me.role, myDepartmentIds: me.myDepartmentIds, allowSelfApproval: !!me.org?.allow_self_approval,
          request: { ...r, departmentCode: dept?.code ?? null } });
        const overdue = r.status === 'pending' && r.due_at && r.due_at < new Date().toISOString();
        return (
          <div key={r.id} className="rounded-xl border border-border p-3 text-sm" data-testid="approval-request">
            <div className="flex flex-wrap items-center gap-2">
              <Badge color={APPROVAL_COLOR[r.status]}>{localPending ? 'Pending synchronization' : label(r.status)}</Badge>
              <span className="font-medium">{r.title}</span>
              {projectName && <span className="text-xs text-muted">· {projectName(r.project_id)}</span>}
              <span className="text-xs text-muted">· Stage {r.stage} {npdStageName(r.stage)} · {label(r.subject_type)}</span>
              {r.version === 0 && <span className="chip bg-yellow-soft">Request pending sync</span>}
              <div className="ml-auto flex gap-2">
                {r.status === 'pending' && !localPending && check.ok && r.version > 0 && <button className="btn-primary text-xs" onClick={() => setDeciding(r)}>Decide</button>}
                {r.status === 'pending' && r.owner_id === me.user.id && !localPending && <button className="btn-ghost text-xs" onClick={() => void update('npd_approval_requests', r.id, { status: 'withdrawn' })}>Withdraw</button>}
              </div>
            </div>
            {!compact && <div className="mt-1 text-xs text-muted">Requested by {me.personName(r.owner_id)} {ago(r.created_at)} · {dept ? `${dept.name} approval` : r.approver_id ? `Approver: ${me.personName(r.approver_id)}` : 'Management approval'}
              {r.due_at && <span className={overdue ? ' font-semibold text-coral' : ''}> · due {fmtDateTime(r.due_at)}{overdue ? ' (overdue)' : ''}</span>}
              {r.status === 'pending' && !check.ok && <> · <i>{check.reason}</i></>}</div>}
            {ds.map((d) => <div key={d.id} className="mt-2 rounded-lg bg-surface-2 p-2 text-xs"><b>{label(d.decision)}</b> by {me.personName(d.owner_id)} · {fmtDateTime(d.client_decided_at ?? d.created_at)}{d.version === 0 ? ' · pending synchronization' : ''}{d.comments ? ` — “${d.comments}”` : ''}</div>)}
          </div>
        );
      })}
      {deciding && <DecideModal req={deciding} onClose={() => setDeciding(null)} />}
    </div>
  );
}
