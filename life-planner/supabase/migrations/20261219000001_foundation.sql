-- =====================================================================
-- LIFE PLANNER 2.0 — 0001 FOUNDATION
-- Sync columns, helper triggers, profiles, settings, organizations,
-- membership, departments, invitations, audit log.
-- =====================================================================

create extension if not exists pgcrypto;

-- Global monotonic sequence used as the sync pull cursor (ADR-002)
create sequence if not exists public.sync_seq;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.org_role as enum
  ('owner','manager','project_manager','department_collaborator','team_member','viewer');
create type public.member_status as enum ('active','suspended');
create type public.workspace_kind as enum ('personal','work');
create type public.task_status as enum
  ('backlog','todo','in_progress','waiting','under_review','completed','cancelled');
create type public.task_priority as enum ('urgent','high','medium','low');
create type public.project_status as enum ('planning','active','on_hold','completed','cancelled');

-- ---------------------------------------------------------------------
-- Sync row trigger: server owns id/owner/version/seq/timestamps (ADR-001/002)
-- ---------------------------------------------------------------------
create or replace function public.tg_sync_row() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    -- Direct client writes (role authenticated/anon) can never spoof ownership.
    -- Trusted SECURITY DEFINER functions (current_user = postgres) may set owner_id,
    -- e.g. a notification owned by its recipient.
    if current_user in ('authenticated','anon') or new.owner_id is null then
      new.owner_id := coalesce(auth.uid(), new.owner_id);
    end if;
    if new.owner_id is null then
      raise exception 'owner_id required' using errcode = '23502';
    end if;
    new.version    := 1;
    new.created_at := coalesce(new.created_at, clock_timestamp());
    if new.created_at > clock_timestamp() + interval '5 minutes' then
      new.created_at := clock_timestamp();  -- reject future-dated client clocks
    end if;
  else
    new.id         := old.id;
    new.owner_id   := old.owner_id;
    new.created_at := old.created_at;
    new.version    := old.version + 1;
  end if;
  new.updated_at := clock_timestamp();
  new.server_seq := nextval('public.sync_seq');
  return new;
end $$;

-- Helper: attach sync trigger to a table
create or replace function public.attach_sync(tbl regclass) returns void
language plpgsql as $$
begin
  execute format('create trigger sync_row before insert or update on %s
                  for each row execute function public.tg_sync_row()', tbl);
  execute format('create index on %s (server_seq)', tbl);
  execute format('create index on %s (owner_id)', tbl);
end $$;

-- ---------------------------------------------------------------------
-- profiles (1:1 auth.users) — public identity only, no private data
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  owner_id    uuid not null references auth.users(id) on delete cascade,
  email       text not null,
  full_name   text not null default '',
  avatar_url  text,
  job_title   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  version     int not null default 1,
  server_seq  bigint not null default nextval('public.sync_seq'),
  constraint profiles_self check (id = owner_id)
);
select public.attach_sync('public.profiles');

-- ---------------------------------------------------------------------
-- user_settings (private)
-- ---------------------------------------------------------------------
create table public.user_settings (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null unique references auth.users(id) on delete cascade,
  theme              text not null default 'system' check (theme in ('light','dark','system')),
  base_currency      char(3) not null default 'EGP',
  timezone           text not null default 'Africa/Cairo',
  week_start         smallint not null default 6 check (week_start between 0 and 6),
  dashboard_layout   jsonb not null default '[]'::jsonb,
  notification_prefs jsonb not null default '{}'::jsonb,
  reading_targets    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version    int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.user_settings');

-- ---------------------------------------------------------------------
-- organizations / membership (Hybrid access model — Decision 3)
-- ---------------------------------------------------------------------
create table public.organizations (
  id                   uuid primary key default gen_random_uuid(),
  owner_id             uuid not null references auth.users(id) on delete restrict,
  name                 text not null check (length(name) between 1 and 120),
  allow_self_approval  boolean not null default false,
  npd_start_rule       text not null default 'first_formal_presentation'
                       check (npd_start_rule in ('first_formal_presentation','approval_date','manual')),
  rnd_meetings_per_week smallint not null default 2 check (rnd_meetings_per_week between 0 and 14),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version    int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.organizations');

create table public.departments (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users(id),
  org_id     uuid not null references public.organizations(id) on delete cascade,
  name       text not null check (length(name) between 1 and 80),
  code       text not null,
  color      text not null default '#6B8AFD',
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version    int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (org_id, code)
);
select public.attach_sync('public.departments');

create table public.org_members (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references auth.users(id),
  org_id            uuid not null references public.organizations(id) on delete cascade,
  user_id           uuid not null references auth.users(id) on delete cascade,
  role              public.org_role not null default 'team_member',
  status            public.member_status not null default 'active',
  department_id     uuid references public.departments(id) on delete set null,
  direct_manager_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version    int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (org_id, user_id)
);
select public.attach_sync('public.org_members');
create index on public.org_members (user_id);

create table public.org_invitations (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users(id),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  email       text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        public.org_role not null default 'team_member' check (role <> 'owner'),
  department_id uuid references public.departments(id) on delete set null,
  token       uuid not null default gen_random_uuid() unique,
  accepted_at timestamptz,
  expires_at  timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version    int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (org_id, email)
);
select public.attach_sync('public.org_invitations');

-- ---------------------------------------------------------------------
-- Authorization helpers (SECURITY DEFINER to avoid RLS recursion)
-- ---------------------------------------------------------------------
create or replace function public.org_role_of(p_org uuid) returns public.org_role
language sql stable security definer set search_path = public as $$
  select m.role from public.org_members m
   where m.org_id = p_org and m.user_id = auth.uid()
     and m.status = 'active' and m.deleted_at is null
$$;

create or replace function public.is_org_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.org_role_of(p_org) is not null
$$;

create or replace function public.has_org_role(p_org uuid, p_roles public.org_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.org_role_of(p_org) = any(p_roles), false)
$$;

-- owner + manager = full business administration
create or replace function public.is_org_admin(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_org_role(p_org, array['owner','manager']::public.org_role[])
$$;

create or replace function public.my_department_ids(p_org uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(m.department_id) filter (where m.department_id is not null), '{}')
    from public.org_members m
   where m.org_id = p_org and m.user_id = auth.uid() and m.status='active' and m.deleted_at is null
$$;

-- ---------------------------------------------------------------------
-- RLS: foundation
-- ---------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.user_settings   enable row level security;
alter table public.organizations   enable row level security;
alter table public.departments     enable row level security;
alter table public.org_members     enable row level security;
alter table public.org_invitations enable row level security;

-- profiles: self + people who share an org (names/avatars only)
create policy profiles_read on public.profiles for select using (
  id = auth.uid() or exists (
    select 1 from public.org_members a join public.org_members b on a.org_id = b.org_id
     where a.user_id = auth.uid() and b.user_id = profiles.id
       and a.status='active' and a.deleted_at is null and b.deleted_at is null)
);
create policy profiles_write on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- settings: strictly private
create policy settings_all on public.user_settings for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- organizations
create policy org_read   on public.organizations for select using (public.is_org_member(id) or owner_id = auth.uid());
create policy org_insert on public.organizations for insert with check (auth.uid() is not null);
create policy org_update on public.organizations for update using (public.has_org_role(id, array['owner']::public.org_role[]));

-- departments: members read; owner/manager manage
create policy dept_read  on public.departments for select using (public.is_org_member(org_id));
create policy dept_write on public.departments for insert with check (public.is_org_admin(org_id));
create policy dept_upd   on public.departments for update using (public.is_org_admin(org_id));

-- members: members see the roster; owner/manager manage (owner role guarded by trigger)
create policy mem_read  on public.org_members for select using (public.is_org_member(org_id) or user_id = auth.uid());
create policy mem_ins   on public.org_members for insert with check (public.is_org_admin(org_id));
create policy mem_upd   on public.org_members for update using (public.is_org_admin(org_id));

create policy inv_read on public.org_invitations for select using (public.is_org_admin(org_id));
create policy inv_ins  on public.org_invitations for insert with check (public.is_org_admin(org_id));
create policy inv_upd  on public.org_invitations for update using (public.is_org_admin(org_id));

-- Only the org owner may grant/revoke the owner role or change the owner's membership
create or replace function public.tg_guard_members() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
begin
  select owner_id into v_owner from public.organizations where id = new.org_id;
  if auth.uid() is null then return new; end if;               -- service role / bootstrap
  if (new.role = 'owner' or (tg_op='UPDATE' and old.role='owner'))
     and auth.uid() <> v_owner then
    raise exception 'Only the organization owner can assign or change the owner role' using errcode='42501';
  end if;
  if tg_op='UPDATE' and old.user_id = v_owner and auth.uid() <> v_owner then
    raise exception 'The organization owner cannot be modified by other members' using errcode='42501';
  end if;
  return new;
end $$;
create trigger guard_members before insert or update on public.org_members
  for each row execute function public.tg_guard_members();

-- ---------------------------------------------------------------------
-- New user bootstrap: profile + settings + own organization (owner)
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_name text;
begin
  v_name := coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email,'@',1));
  insert into public.profiles(id, owner_id, email, full_name) values (new.id, new.id, new.email, v_name);
  insert into public.user_settings(owner_id) values (new.id);
  insert into public.organizations(owner_id, name) values (new.id, v_name || '''s Company') returning id into v_org;
  insert into public.org_members(owner_id, org_id, user_id, role) values (new.id, v_org, new.id, 'owner');
  insert into public.departments(owner_id, org_id, name, code, color)
  select new.id, v_org, d.name, d.code, d.color from (values
    ('Marketing','MKT','#B79CED'),('Sales','SAL','#7FC8A9'),('Sales Operations','SOP','#8FD3C1'),
    ('Finance','FIN','#F6D365'),('Production','PRD','#F4A261'),('Quality','QA','#6B8AFD'),
    ('R&D','RND','#E58FB4'),('Procurement','PRC','#9CC5FF'),('Warehouse','WH','#C2B280'),
    ('Logistics','LOG','#A3C4BC'),('IT','IT','#9AA5B1'),('Management','MGT','#1F2A44')) d(name, code, color);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accept an invitation (called by the invited, signed-in user)
create or replace function public.accept_invitation(p_token uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv public.org_invitations; v_email text;
begin
  select email into v_email from auth.users where id = auth.uid();
  select * into inv from public.org_invitations
   where token = p_token and accepted_at is null and deleted_at is null and expires_at > now();
  if inv.id is null then raise exception 'Invitation not found or expired' using errcode='P0002'; end if;
  if lower(inv.email) <> lower(v_email) then
    raise exception 'Invitation was issued to a different email' using errcode='42501';
  end if;
  insert into public.org_members(owner_id, org_id, user_id, role, department_id)
  values (inv.owner_id, inv.org_id, auth.uid(), inv.role, inv.department_id)
  on conflict (org_id, user_id) do update set status='active', role=excluded.role, deleted_at=null;
  update public.org_invitations set accepted_at = now() where id = inv.id;
  return inv.org_id;
end $$;

-- ---------------------------------------------------------------------
-- Audit log (business tables only — personal data is never audited to others)
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id         bigint generated always as identity primary key,
  org_id     uuid references public.organizations(id) on delete cascade,
  actor_id   uuid,
  entity     text not null,
  entity_id  uuid not null,
  action     text not null check (action in ('insert','update','delete')),
  changes    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_logs (org_id, created_at desc);
create index on public.audit_logs (entity, entity_id);
alter table public.audit_logs enable row level security;
create policy audit_read on public.audit_logs for select using (public.is_org_admin(org_id));
-- no insert/update/delete policies: only the SECURITY DEFINER trigger writes

create or replace function public.tg_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_changes jsonb := '{}'; k text; v_org uuid; n jsonb; o jsonb;
begin
  n := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  o := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_org := coalesce((n->>'org_id')::uuid, (o->>'org_id')::uuid);
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if k not in ('updated_at','server_seq','version') and (n->k) is distinct from (o->k) then
        v_changes := v_changes || jsonb_build_object(k, jsonb_build_array(o->k, n->k));
      end if;
    end loop;
    if v_changes = '{}'::jsonb then return new; end if;
  elsif tg_op = 'INSERT' then v_changes := n;
  end if;
  insert into public.audit_logs(org_id, actor_id, entity, entity_id, action, changes)
  values (v_org, auth.uid(), tg_table_name, coalesce((n->>'id')::uuid, (o->>'id')::uuid),
          case when tg_op='UPDATE' and (n->>'deleted_at') is not null and (o->>'deleted_at') is null
               then 'delete' else lower(tg_op) end, v_changes);
  return coalesce(new, old);
end $$;

create or replace function public.attach_audit(tbl regclass) returns void
language plpgsql as $$
begin
  execute format('create trigger audit_row after insert or update or delete on %s
                  for each row execute function public.tg_audit()', tbl);
end $$;

select public.attach_audit('public.organizations');
select public.attach_audit('public.departments');
select public.attach_audit('public.org_members');
