import { useState } from 'react';
import { Alert, View } from 'react-native';
import { APPROVAL_DECISIONS, NPD_STAGES, canDecide, decisionSchema, npdPipeline, today, type ApprovalDecision, type NpdApprovalDecision, type NpdApprovalRequest, type NpdProject, type Row } from '@lp/core';
import { useMutate, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { useTheme } from '@/lib/theme';
import { Button, Card, Chip, Empty, Input, Loading, Screen, Segmented, SyncBadge, T } from '@/components/ui';

const LABEL: Record<ApprovalDecision, string> = { approved: 'Approve', rejected: 'Reject', changes_requested: 'Request changes' };

function Decide({ req, onDone }: { req: NpdApprovalRequest; onDone: () => void }) {
  const { create } = useMutate();
  const [decision, setDecision] = useState<ApprovalDecision>('approved'); const [comments, setComments] = useState('');
  const submit = async () => {
    const v = { request_id: req.id, decision, comments: comments.trim() || null };
    const r = decisionSchema.safeParse(v);
    if (!r.success) return Alert.alert('Check the decision', r.error.issues[0]?.message ?? 'Invalid');
    await create('npd_approval_decisions', { ...v, client_decided_at: new Date().toISOString(), evidence_attachment_ids: [] });
    Alert.alert('Decision recorded', 'Pending Synchronization until the server validates it. Decisions are permanent and audited.');
    onDone();
  };
  return <View style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>{APPROVAL_DECISIONS.map((d) => <Button key={d} small kind={decision === d ? 'primary' : 'outline'} label={LABEL[d]} onPress={() => setDecision(d)} />)}</View>
    <Input placeholder={decision === 'approved' ? 'Comments (optional)' : 'Reason (required)'} value={comments} onChangeText={setComments} multiline />
    <View style={{ flexDirection: 'row', gap: 8 }}><Button label="Record decision" kind={decision === 'approved' ? 'primary' : 'danger'} onPress={() => void submit()} /><Button kind="ghost" label="Cancel" onPress={onDone} /></View>
  </View>;
}

export default function Npd() {
  const c = useTheme(); const me = useMe();
  const projects = useRows<NpdProject>('npd_projects'); const plan = useRows<Row<'npd_stage_plan'>>('npd_stage_plan');
  const reqs = useRows<NpdApprovalRequest>('npd_approval_requests'); const decisions = useRows<NpdApprovalDecision>('npd_approval_decisions');
  const [tab, setTab] = useState<'approvals' | 'pipeline'>('approvals'); const [open, setOpen] = useState<string | null>(null);
  if (!projects || !plan || !reqs || !decisions) return <Loading />;
  if (!me.org) return <Screen title="NPD"><Empty text="NPD is part of your organization workspace. You are not a member of an organization yet." /></Screen>;
  const mine = projects.filter((p) => p.org_id === me.org!.id);
  const pipe = npdPipeline(mine, plan, today());
  const name = (id: string) => { const p = mine.find((x) => x.id === id); return p ? p.final_product_name || p.name : 'Project'; };
  const pending = reqs.filter((r) => r.org_id === me.org!.id && r.status === 'pending');
  const check = (r: NpdApprovalRequest) => canDecide({ userId: me.user.id, role: me.role, myDepartmentIds: me.myDepartmentIds, allowSelfApproval: !!me.org?.allow_self_approval,
    request: { ...r, departmentCode: me.departments.find((d) => d.id === r.department_id)?.code ?? null } });
  const awaiting = pending.filter((r) => check(r).ok);
  const localDecided = new Set(decisions.filter((d) => d.version === 0).map((d) => d.request_id));
  return (
    <Screen title="NPD" right={<SyncBadge />}>
      <Segmented value={tab} onChange={setTab} options={[{ id: 'approvals', label: `Awaiting me (${awaiting.length})` }, { id: 'pipeline', label: 'Pipeline' }]} />
      {tab === 'approvals' ? (!awaiting.length ? <Empty text="No approvals waiting for you." /> : awaiting.map((r) => (
        <Card key={r.id} title={r.title}>
          <T muted size={12}>{name(r.project_id)} · Stage {r.stage} · {r.subject_type.replace(/_/g, ' ')}{r.due_at ? ` · due ${r.due_at.slice(0, 10)}` : ''}</T>
          {localDecided.has(r.id) ? <Chip label="Decision pending synchronization" color={c.amber} />
            : open === r.id ? <Decide req={r} onDone={() => setOpen(null)} /> : <Button small label="Decide" onPress={() => setOpen(r.id)} />}
        </Card>)))
        : <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[['Active', pipe.active], ['Delayed', pipe.delayedIds.length], ['Launched', pipe.launched], ['On hold', pipe.onHold]].map(([l, v]) =>
              <Card key={l} style={{ flex: 1, padding: 10 }}><T bold size={20}>{v}</T><T muted size={11}>{l}</T></Card>)}
          </View>
          {NPD_STAGES.map((s) => {
            const list = mine.filter((p) => p.status === 'active' && p.stage === s.stage);
            return <Card key={s.stage} title={`${s.stage}. ${s.name} (${list.length})`}>
              {list.length ? list.map((p) => <View key={p.id} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <T style={{ flex: 1 }} lines={1}>{p.final_product_name || p.name}</T>{pipe.delayedIds.includes(p.id) ? <Chip label="Delayed" color={c.coral} /> : null}</View>)
                : <T muted size={12}>No active projects</T>}</Card>;
          })}
          <T muted size={12}>Stages are fixed and cannot be skipped. Stage moves, gates and documents are managed in the web workspace.</T>
        </>}
    </Screen>
  );
}
