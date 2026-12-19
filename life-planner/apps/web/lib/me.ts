'use client';
import { useMemo, useEffect, useState } from 'react';
import type { Department, OrgMember, OrgRole, Row } from '@lp/core';
import { useApp, useRows } from './app-context';

export type Profile = Row<'profiles'>;
export type Settings = Row<'user_settings'>;
export type Org = Row<'organizations'>;

const ORG_KEY = 'current_org';

/** Identity + organization context, read from the local database (works offline). */
export function useMe() {
  const { user, store } = useApp();
  const profiles = useRows<Profile>('profiles');
  const settingsRows = useRows<Settings>('user_settings');
  const members = useRows<OrgMember>('org_members');
  const orgs = useRows<Org>('organizations');
  const departments = useRows<Department>('departments');
  const [orgId, setOrgIdState] = useState<string | null>(null);

  useEffect(() => { void store.getMeta<string>(ORG_KEY).then((v) => setOrgIdState(v ?? null)); }, [store]);

  return useMemo(() => {
    const myMemberships = (members ?? []).filter((m) => m.user_id === user.id && m.status === 'active');
    const membership = myMemberships.find((m) => m.org_id === orgId) ?? myMemberships[0] ?? null;
    const org = (orgs ?? []).find((o) => o.id === membership?.org_id) ?? null;
    const role = (membership?.role ?? null) as OrgRole | null;
    const orgMembers = (members ?? []).filter((m) => m.org_id === org?.id && m.status === 'active');
    const orgDepartments = (departments ?? []).filter((d) => d.org_id === org?.id);
    const people = new Map((profiles ?? []).map((p) => [p.id, p]));
    const myDepartmentIds = myMemberships.filter((m) => m.org_id === org?.id && m.department_id).map((m) => m.department_id!) ;
    return {
      loading: profiles === undefined || members === undefined || orgs === undefined,
      user, profile: people.get(user.id) ?? null,
      settings: (settingsRows ?? []).find((s) => s.owner_id === user.id) ?? null,
      memberships: myMemberships, membership, org, orgs: orgs ?? [], role,
      orgMembers, departments: orgDepartments, myDepartmentIds, people,
      personName: (id: string | null | undefined) => (id ? people.get(id)?.full_name || people.get(id)?.email || 'Unknown user' : '—'),
      setOrg: async (id: string) => { await store.setMeta(ORG_KEY, id); setOrgIdState(id); },
    };
  }, [profiles, settingsRows, members, orgs, departments, orgId, user, store]);
}
