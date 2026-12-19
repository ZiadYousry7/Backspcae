import { useMemo } from 'react';
import type { Department, OrgMember, OrgRole, Row } from '@lp/core';
import { useApp, useRows } from './app-context';

/** Identity + organization context from the local database (works offline). */
export function useMe() {
  const { user } = useApp();
  const profiles = useRows<Row<'profiles'>>('profiles');
  const settings = useRows<Row<'user_settings'>>('user_settings');
  const members = useRows<OrgMember>('org_members');
  const orgs = useRows<Row<'organizations'>>('organizations');
  const departments = useRows<Department>('departments');
  return useMemo(() => {
    const membership = (members ?? []).find((m) => m.user_id === user.id && m.status === 'active') ?? null;
    const org = (orgs ?? []).find((o) => o.id === membership?.org_id) ?? null;
    const people = new Map((profiles ?? []).map((p) => [p.id, p]));
    return {
      user, profile: people.get(user.id) ?? null, settings: (settings ?? []).find((s) => s.owner_id === user.id) ?? null,
      membership, org, role: (membership?.role ?? null) as OrgRole | null,
      myDepartmentIds: (members ?? []).filter((m) => m.user_id === user.id && m.org_id === org?.id && m.department_id).map((m) => m.department_id!),
      departments: (departments ?? []).filter((d) => d.org_id === org?.id),
      personName: (id: string | null | undefined) => (id ? people.get(id)?.full_name || people.get(id)?.email || 'Unknown' : '—'),
    };
  }, [user, profiles, settings, members, orgs, departments]);
}
