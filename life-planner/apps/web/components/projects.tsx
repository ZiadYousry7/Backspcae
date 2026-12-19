'use client';
import { PRIORITIES, PRIORITY_LABEL, PROJECT_STATUSES, CURRENCIES, can, projectSchema, type Project } from '@lp/core';
import { useMutate } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { EntityForm, opts, type FieldSpec } from './form';
import { Modal } from './ui';

export function projectFields(ws: 'personal' | 'work', people: { value: string; label: string }[]): FieldSpec[] {
  return [
    { name: 'name', label: 'Project name', type: 'text', required: true, span: 2 },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'objective', label: 'Objective', type: 'textarea', rows: 2 },
    { name: 'status', label: 'Status', type: 'select', required: true, options: opts(PROJECT_STATUSES) },
    { name: 'priority', label: 'Priority', type: 'select', required: true, options: opts(PRIORITIES, PRIORITY_LABEL) },
    { name: 'start_date', label: 'Start date', type: 'date' },
    { name: 'deadline', label: 'Deadline', type: 'date' },
    ...(ws === 'work' ? [{ name: 'project_owner_id', label: 'Project owner', type: 'select' as const, options: people }] : []),
    { name: 'currency', label: 'Budget currency', type: 'select', options: opts(CURRENCIES) },
    { name: 'budget_minor', label: 'Budget', type: 'money', currencyField: 'currency', showIf: (v) => !!v.currency, clearWhenHidden: true },
    { name: 'color', label: 'Color', type: 'color' },
  ];
}

export function ProjectModal({ open, onClose, project, workspace }: { open: boolean; onClose: () => void; project?: Project | null; workspace: 'personal' | 'work' }) {
  const { create, update } = useMutate();
  const me = useMe();
  if (!open) return null;
  const ws = project?.workspace ?? workspace;
  if (ws === 'work' && !project && !can(me.role, 'project.create')) return <Modal open onClose={onClose} title="New work project"><p className="text-sm">Your role cannot create work projects. Ask a manager or project manager.</p></Modal>;
  const people = me.orgMembers.map((m) => ({ value: m.user_id, label: me.personName(m.user_id) }));
  return (
    <Modal open onClose={onClose} title={project ? 'Edit project' : ws === 'work' ? 'New work project' : 'New personal project'} wide>
      <EntityForm fields={projectFields(ws, people)} schema={projectSchema}
        initial={project ?? { workspace: ws, org_id: ws === 'work' ? me.org?.id : null, status: 'active', priority: 'medium', project_owner_id: ws === 'work' ? me.user.id : null, color: '#6B8AFD' }}
        onSubmit={async (v) => {
          const values = { ...v, workspace: ws, org_id: ws === 'work' ? (project?.org_id ?? me.org?.id) : null };
          if (project) await update('projects', project.id, values); else await create('projects', values);
          onClose();
        }} onCancel={onClose} />
    </Modal>
  );
}
