'use client';
import { useMemo } from 'react';
import {
  gateBlockers, npdAccess, today, type Meeting, type NpdApprovalDecision, type NpdApprovalRequest, type NpdCosting, type NpdCostingLine,
  type NpdForecast, type NpdFormulation, type NpdFormulationItem, type NpdProject, type NpdSample, type Row, type Task,
} from '@lp/core';
import { useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';

export type Requirement = Row<'npd_stage_requirements'>;
export type ChecklistItem = Row<'npd_checklist_items'>;
export type StagePlan = Row<'npd_stage_plan'>;
export type StageData = Row<'npd_stage_data'>;
export type StageHistory = Row<'npd_stage_history'>;
export type Risk = Row<'npd_risks'>;
export type ProjectDept = Row<'npd_project_departments'>;
export type ProjectMember = Row<'npd_project_members'>;
export type Performance = Row<'npd_performance'>;
export type Attachment = Row<'attachments'>;

const by = <T extends { project_id: string }>(rows: T[] | undefined, id: string) => (rows ?? []).filter((r) => r.project_id === id);

/** Everything about one NPD project, read from the local database. */
export function useNpd(project: NpdProject | null | undefined) {
  const id = project?.id ?? '';
  const requirements = useRows<Requirement>('npd_stage_requirements');
  const approvals = useRows<NpdApprovalRequest>('npd_approval_requests');
  const decisions = useRows<NpdApprovalDecision>('npd_approval_decisions');
  const checklist = useRows<ChecklistItem>('npd_checklist_items');
  const plan = useRows<StagePlan>('npd_stage_plan');
  const stageData = useRows<StageData>('npd_stage_data');
  const history = useRows<StageHistory>('npd_stage_history');
  const risks = useRows<Risk>('npd_risks');
  const formulations = useRows<NpdFormulation>('npd_formulations');
  const fItems = useRows<NpdFormulationItem>('npd_formulation_items');
  const samples = useRows<NpdSample>('npd_samples');
  const costings = useRows<NpdCosting>('npd_costings');
  const cLines = useRows<NpdCostingLine>('npd_costing_lines');
  const forecasts = useRows<NpdForecast>('npd_forecasts');
  const performance = useRows<Performance>('npd_performance');
  const depts = useRows<ProjectDept>('npd_project_departments');
  const members = useRows<ProjectMember>('npd_project_members');
  const tasks = useRows<Task>('tasks');
  const meetings = useRows<Meeting>('meetings');
  const attachments = useRows<Attachment>('attachments');
  const me = useMe();

  return useMemo(() => {
    if (!project) return null;
    const f = by(formulations, id);
    const fIds = new Set(f.map((x) => x.id));
    const c = by(costings, id);
    const cIds = new Set(c.map((x) => x.id));
    const reqs = (requirements ?? []).filter((r) => r.org_id === project.org_id).sort((a, b) => a.stage - b.stage || a.sort_order - b.sort_order);
    const appr = by(approvals, id).sort((a, b) => b.created_at.localeCompare(a.created_at));
    const apprIds = new Set(appr.map((a) => a.id));
    const docs = (attachments ?? []).filter((a) => a.entity_type === 'npd_project' && a.entity_id === id);
    const items = by(checklist, id);
    const satisfied = (r: Requirement) =>
      r.kind === 'approval' ? appr.some((a) => a.requirement_id === r.id && a.status === 'approved')
      : r.kind === 'document' ? docs.some((d) => d.category === r.code)
      : (() => { const xs = items.filter((i) => i.requirement_id === r.id); return xs.length > 0 && xs.every((i) => i.is_done); })();
    const stageReqs = reqs.filter((r) => r.stage === project.stage);
    const pDepts = by(depts, id);
    const pMembers = by(members, id);
    const samp = by(samples, id);
    const fc = by(forecasts, id);
    const blockers = gateBlockers({
      stage: project.stage, project, departments: pDepts.length, approvedSamples: samp.filter((s) => s.status === 'approved').length,
      approvedFormulation: f.some((x) => x.status === 'approved'), approvedCosting: c.some((x) => x.status === 'approved'),
      approvedForecast: fc.some((x) => x.status === 'approved'),
      requirements: stageReqs.map((r) => ({ kind: r.kind, label: r.label, is_mandatory: r.is_mandatory, satisfied: satisfied(r) })), today: today(),
    });
    const member = pMembers.find((m) => m.user_id === me.user.id) ?? null;
    const access = npdAccess({ userId: me.user.id, role: me.role, myDepartmentIds: me.myDepartmentIds, project, member: member as never,
      projectDepartmentIds: pDepts.map((d) => d.department_id) });
    return {
      project, access, blockers, requirements: reqs, stageReqs, satisfied, approvals: appr,
      decisions: (decisions ?? []).filter((d) => apprIds.has(d.request_id)).sort((a, b) => a.created_at.localeCompare(b.created_at)),
      checklist: items, plan: by(plan, id).sort((a, b) => a.stage - b.stage), stageData: by(stageData, id),
      history: by(history, id).sort((a, b) => a.created_at.localeCompare(b.created_at)), risks: by(risks, id),
      formulations: f.sort((a, b) => b.version_no - a.version_no), formulationItems: (fItems ?? []).filter((i) => fIds.has(i.formulation_id)),
      samples: samp.sort((a, b) => b.sample_date.localeCompare(a.sample_date) || b.version_no - a.version_no),
      costings: c.sort((a, b) => b.version_no - a.version_no), costingLines: (cLines ?? []).filter((l) => cIds.has(l.costing_id)),
      forecasts: fc.sort((a, b) => a.period_start.localeCompare(b.period_start)), performance: by(performance, id).sort((a, b) => a.period_start.localeCompare(b.period_start)),
      departments: pDepts, members: pMembers,
      tasks: (tasks ?? []).filter((t) => t.npd_project_id === id), meetings: (meetings ?? []).filter((m) => m.npd_project_id === id), documents: docs,
      loading: !requirements || !approvals || !tasks,
    };
  }, [project, id, requirements, approvals, decisions, checklist, plan, stageData, history, risks, formulations, fItems, samples, costings, cLines, forecasts, performance, depts, members, tasks, meetings, attachments, me]);
}
export type NpdData = NonNullable<ReturnType<typeof useNpd>>;

export const IMPORTANCE_COLOR: Record<string, string> = { low: '#7FC8A9', medium: '#6B8AFD', high: '#F4A261', critical: '#E76F6F' };
export const APPROVAL_COLOR: Record<string, string> = { pending: '#F6D365', approved: '#7FC8A9', rejected: '#E76F6F', changes_requested: '#F4A261', withdrawn: '#9AA3B8', draft: '#9AA3B8', submitted: '#6B8AFD', superseded: '#C0C4CC' };
