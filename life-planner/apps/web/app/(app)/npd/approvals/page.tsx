'use client';
import { useMemo, useState } from 'react';
import { canDecide, type NpdApprovalDecision, type NpdApprovalRequest, type NpdProject } from '@lp/core';
import { useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { ApprovalList } from '@/components/npd/approvals';
import { Card, PageHeader, Segmented, Spinner, Stat } from '@/components/ui';

export default function ApprovalsPage() {
  const reqs = useRows<NpdApprovalRequest>('npd_approval_requests');
  const decisions = useRows<NpdApprovalDecision>('npd_approval_decisions');
  const projects = useRows<NpdProject>('npd_projects');
  const me = useMe();
  const [tab, setTab] = useState<'mine' | 'requested' | 'all'>('mine');
  const name = (id: string) => { const p = (projects ?? []).find((x) => x.id === id); return p ? p.final_product_name || p.name : 'Project'; };
  const sorted = useMemo(() => [...(reqs ?? [])].filter((r) => r.org_id === me.org?.id).sort((a, b) => b.created_at.localeCompare(a.created_at)), [reqs, me.org]);
  if (!reqs) return <Spinner />;
  const decidable = sorted.filter((r) => r.status === 'pending' && canDecide({ userId: me.user.id, role: me.role, myDepartmentIds: me.myDepartmentIds, allowSelfApproval: !!me.org?.allow_self_approval,
    request: { ...r, departmentCode: me.departments.find((d) => d.id === r.department_id)?.code ?? null } }).ok);
  const mineReq = sorted.filter((r) => r.owner_id === me.user.id);
  const overdue = sorted.filter((r) => r.status === 'pending' && r.due_at && r.due_at < new Date().toISOString());
  const list = tab === 'mine' ? decidable : tab === 'requested' ? mineReq : sorted;
  return (
    <div>
      <PageHeader title="Approvals" subtitle="Every decision is permanent and audited. Offline decisions stay “Pending Synchronization” until the server validates them."
        actions={<Segmented value={tab} onChange={setTab} options={[{ id: 'mine', label: `Awaiting me (${decidable.length})` }, { id: 'requested', label: 'Requested by me' }, { id: 'all', label: 'All' }]} />} />
      <div className="mb-4 grid grid-cols-3 gap-3"><Stat label="Awaiting my decision" value={decidable.length} tone="yellow" /><Stat label="Overdue" value={overdue.length} tone={overdue.length ? 'coral' : 'green'} /><Stat label="Total requests" value={sorted.length} tone="blue" /></div>
      <Card><ApprovalList requests={list} decisions={decisions ?? []} projectName={name} /></Card>
    </div>
  );
}
