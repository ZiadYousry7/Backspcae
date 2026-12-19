// UI-side mirror of the RLS rules (docs/USER_ROLES_AND_PERMISSIONS.md).
// Used to show/hide actions only — the database is the enforcement point.
import type { OrgRole } from './constants';

export type Capability =
  | 'org.manage_members' | 'org.grant_owner' | 'org.manage_departments' | 'org.manage_automations' | 'org.view_audit'
  | 'org.view_all_work' | 'project.create' | 'task.create' | 'npd.submit_idea' | 'npd.configure_requirements'
  | 'npd.send_back' | 'reports.management';

const MATRIX: Record<Capability, OrgRole[]> = {
  'org.manage_members': ['owner', 'manager'],
  'org.grant_owner': ['owner'],
  'org.manage_departments': ['owner', 'manager'],
  'org.manage_automations': ['owner', 'manager'],
  'org.view_audit': ['owner', 'manager'],
  'org.view_all_work': ['owner', 'manager'],
  'project.create': ['owner', 'manager', 'project_manager'],
  'task.create': ['owner', 'manager', 'project_manager', 'department_collaborator', 'team_member'],
  'npd.submit_idea': ['owner', 'manager', 'project_manager', 'department_collaborator', 'team_member'],
  'npd.configure_requirements': ['owner', 'manager'],
  'npd.send_back': ['owner', 'manager'],
  'reports.management': ['owner', 'manager'],
};

export const can = (role: OrgRole | null | undefined, cap: Capability) => !!role && MATRIX[cap].includes(role);
export const isAdmin = (role: OrgRole | null | undefined) => role === 'owner' || role === 'manager';

export interface NpdAccessContext {
  userId: string; role: OrgRole | null; myDepartmentIds: string[];
  project: { owner_id: string; project_owner_id: string | null; direct_manager_id: string | null; cc_user_ids: string[]; stage: number };
  member?: { role: 'lead' | 'contributor' | 'reviewer' | 'viewer' } | null;
  projectDepartmentIds: string[];
}

export function npdAccess(c: NpdAccessContext) {
  const admin = isAdmin(c.role);
  const inDept = c.projectDepartmentIds.some((d) => c.myDepartmentIds.includes(d));
  const read = admin || c.project.owner_id === c.userId || c.project.project_owner_id === c.userId ||
    c.project.direct_manager_id === c.userId || c.project.cc_user_ids.includes(c.userId) || !!c.member || inDept;
  const write = c.role !== 'viewer' && (admin || c.project.project_owner_id === c.userId ||
    (c.project.owner_id === c.userId && c.project.stage <= 2) || c.member?.role === 'lead' || c.member?.role === 'contributor' || inDept);
  const govern = admin || c.project.project_owner_id === c.userId || c.member?.role === 'lead';
  return { read, write, govern, moveStage: govern, editControlled: govern };
}

/** Mirrors tg_decision_apply authorization (designated approver / dept / management). */
export function canDecide(c: {
  userId: string; role: OrgRole | null; myDepartmentIds: string[]; allowSelfApproval: boolean;
  request: { owner_id: string; approver_id: string | null; department_id: string | null; departmentCode?: string | null; status: string };
}): { ok: boolean; reason?: string } {
  const r = c.request;
  if (r.status !== 'pending') return { ok: false, reason: 'Already decided' };
  if (r.approver_id && r.approver_id !== c.userId) return { ok: false, reason: 'Assigned to another approver' };
  if (!r.approver_id) {
    if (r.departmentCode === 'MGT' || !r.department_id) { if (!isAdmin(c.role)) return { ok: false, reason: 'Management approval' }; }
    else if (!(isAdmin(c.role) || ((c.role === 'project_manager' || c.role === 'department_collaborator') && c.myDepartmentIds.includes(r.department_id))))
      return { ok: false, reason: 'Not an approver for this department' };
  }
  if (r.owner_id === c.userId && !c.allowSelfApproval) return { ok: false, reason: 'Self-approval is disabled' };
  return { ok: true };
}

export function canManageTask(c: { userId: string; role: OrgRole | null; task: { workspace: string; owner_id: string; assignee_id: string | null } }) {
  if (c.task.workspace === 'personal') return { manage: c.task.owner_id === c.userId, progress: c.task.owner_id === c.userId };
  const manage = isAdmin(c.role) || c.task.owner_id === c.userId;
  return { manage, progress: manage || c.task.assignee_id === c.userId };
}
