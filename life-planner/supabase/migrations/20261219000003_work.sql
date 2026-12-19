-- =====================================================================
-- LIFE PLANNER 2.0 — 0003 TASKS, PROJECTS, MEETINGS, COLLABORATION
-- Personal workspace rows: owner-only. Work rows: org/project/assignment based.
-- =====================================================================
set check_function_bodies = off;

-- ------------------------------ PROJECTS ------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  workspace public.workspace_kind not null default 'work',
  org_id uuid references public.organizations(id) on delete cascade,
  name text not null check (length(name) between 1 and 200),
  description text,
  objective text,
  start_date date,
  deadline date,
  project_owner_id uuid references auth.users(id) on delete set null,
  priority public.task_priority not null default 'medium',
  status public.project_status not null default 'planning',
  budget_minor bigint check (budget_minor is null or budget_minor >= 0),
  currency char(3),
  color text not null default '#6B8AFD',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check ((workspace = 'personal' and org_id is null) or (workspace = 'work' and org_id is not null)),
  check (deadline is null or start_date is null or deadline >= start_date),
  check (budget_minor is null or currency is not null)
);
select public.attach_sync('public.projects');
create index on public.projects (org_id);

create table public.project_members (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  org_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('manager','member','viewer')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (project_id, user_id)
);
select public.attach_sync('public.project_members');
create index on public.project_members (user_id);

create or replace function public.project_visible(p_id uuid, p_workspace public.workspace_kind, p_org uuid,
  p_owner uuid, p_project_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (p_workspace = 'personal' and p_owner = auth.uid())
      or (p_workspace = 'work' and public.is_org_member(p_org) and (
           public.is_org_admin(p_org) or p_owner = auth.uid() or p_project_owner = auth.uid()
           or exists (select 1 from public.project_members m
                       where m.project_id = p_id and m.user_id = auth.uid() and m.deleted_at is null)))
$$;

create or replace function public.can_read_project(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select public.project_visible(p.id, p.workspace, p.org_id, p.owner_id, p.project_owner_id)
                     from public.projects p where p.id = p_id), false)
$$;

create or replace function public.can_write_project(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.projects p
     where p.id = p_id and (
       (p.workspace = 'personal' and p.owner_id = auth.uid())
       or (p.workspace = 'work' and public.is_org_member(p.org_id) and (
            public.is_org_admin(p.org_id) or p.owner_id = auth.uid() or p.project_owner_id = auth.uid()
            or exists (select 1 from public.project_members m
                        where m.project_id = p.id and m.user_id = auth.uid()
                          and m.role = 'manager' and m.deleted_at is null)))))
$$;

alter table public.projects enable row level security;
create policy proj_read on public.projects for select using (public.project_visible(id, workspace, org_id, owner_id, project_owner_id));
create policy proj_ins on public.projects for insert with check (
  (workspace = 'personal' and owner_id = auth.uid())
  or (workspace = 'work' and public.has_org_role(org_id, array['owner','manager','project_manager']::public.org_role[])));
create policy proj_upd on public.projects for update using (public.can_write_project(id));

alter table public.project_members enable row level security;
create policy pm_read on public.project_members for select using (public.can_read_project(project_id));
create policy pm_ins on public.project_members for insert with check (public.can_write_project(project_id));
create policy pm_upd on public.project_members for update using (public.can_write_project(project_id));

create table public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  due_date date,
  is_done boolean not null default false,
  done_at timestamptz,
  sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.project_milestones');
alter table public.project_milestones enable row level security;
create policy pms_read on public.project_milestones for select using (public.can_read_project(project_id));
create policy pms_ins on public.project_milestones for insert with check (public.can_write_project(project_id));
create policy pms_upd on public.project_milestones for update using (public.can_write_project(project_id));

create table public.project_dependencies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.projects(id) on delete cascade,
  depends_on_id uuid not null references public.projects(id) on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check (project_id <> depends_on_id), unique (project_id, depends_on_id)
);
select public.attach_sync('public.project_dependencies');
alter table public.project_dependencies enable row level security;
create policy pd_read on public.project_dependencies for select using (public.can_read_project(project_id));
create policy pd_ins on public.project_dependencies for insert with check (public.can_write_project(project_id) and public.can_read_project(depends_on_id));
create policy pd_upd on public.project_dependencies for update using (public.can_write_project(project_id));

-- ------------------------------- TASKS --------------------------------
create table public.task_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  workspace public.workspace_kind not null,
  name text not null check (length(name) between 1 and 80),
  color text not null default '#6B8AFD',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.task_categories');

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),          -- creator
  workspace public.workspace_kind not null default 'personal',
  org_id uuid references public.organizations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  goal_id uuid references public.goals(id) on delete set null,
  npd_project_id uuid,                                       -- FK added in NPD migration
  npd_stage smallint check (npd_stage between 1 and 10),
  category_id uuid references public.task_categories(id) on delete set null,
  parent_task_id uuid references public.tasks(id) on delete cascade,
  title text not null check (length(title) between 1 and 300),
  description text,
  priority public.task_priority not null default 'medium',
  status public.task_status not null default 'todo',
  start_date date,
  due_date date,
  start_time time,
  duration_min int check (duration_min is null or duration_min between 1 and 10080),
  actual_min int check (actual_min is null or actual_min >= 0),
  assignee_id uuid references auth.users(id) on delete set null,
  reminder_at timestamptz,
  recurrence jsonb,                        -- {freq, interval, byweekday[], until}
  notes text,
  links jsonb not null default '[]'::jsonb,
  top_priority_on date,                    -- "Top 3 priorities" for that day
  color text,
  sort_order double precision not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check ((workspace = 'personal' and org_id is null) or (workspace = 'work' and org_id is not null)),
  check (due_date is null or start_date is null or due_date >= start_date),
  check (workspace = 'work' or npd_project_id is null)
);
select public.attach_sync('public.tasks');
create index on public.tasks (org_id, status);
create index on public.tasks (assignee_id);
create index on public.tasks (project_id);
create index on public.tasks (due_date);

-- forward-declared; replaced in the NPD migration
create or replace function public.can_read_npd(p_id uuid) returns boolean
language sql stable as $$ select false $$;

create or replace function public.task_visible(p_id uuid, p_workspace public.workspace_kind, p_org uuid, p_owner uuid,
  p_assignee uuid, p_project uuid, p_npd uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (p_workspace = 'personal' and p_owner = auth.uid())
      or (p_workspace = 'work' and public.is_org_member(p_org) and (
           public.is_org_admin(p_org) or p_owner = auth.uid() or p_assignee = auth.uid()
           or exists (select 1 from public.task_collaborators c where c.task_id = p_id and c.user_id = auth.uid() and c.deleted_at is null)
           or (p_project is not null and public.can_read_project(p_project))
           or (p_npd is not null and public.can_read_npd(p_npd))))
$$;

create or replace function public.can_read_task(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select public.task_visible(t.id, t.workspace, t.org_id, t.owner_id, t.assignee_id, t.project_id, t.npd_project_id)
                     from public.tasks t where t.id = p_id), false)
$$;

create or replace function public.can_manage_task(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.tasks t where t.id = p_id and (
      (t.workspace = 'personal' and t.owner_id = auth.uid())
      or (t.workspace = 'work' and public.is_org_member(t.org_id) and (
           public.is_org_admin(t.org_id) or t.owner_id = auth.uid()
           or (t.project_id is not null and public.can_write_project(t.project_id))))))
$$;

create table public.task_collaborators (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (task_id, user_id)
);
select public.attach_sync('public.task_collaborators');

create table public.task_checklist_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  task_id uuid not null references public.tasks(id) on delete cascade,
  label text not null check (length(label) between 1 and 300),
  is_done boolean not null default false,
  sort_order double precision not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.task_checklist_items');
create index on public.task_checklist_items (task_id);

create table public.task_dependencies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  task_id uuid not null references public.tasks(id) on delete cascade,
  depends_on_id uuid not null references public.tasks(id) on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check (task_id <> depends_on_id), unique (task_id, depends_on_id)
);
select public.attach_sync('public.task_dependencies');

create table public.task_departments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  task_id uuid not null references public.tasks(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (task_id, department_id)
);
select public.attach_sync('public.task_departments');

alter table public.tasks enable row level security;
create policy task_read on public.tasks for select using (public.task_visible(id, workspace, org_id, owner_id, assignee_id, project_id, npd_project_id));
create policy task_ins on public.tasks for insert with check (
  (workspace = 'personal' and owner_id = auth.uid() and (assignee_id is null or assignee_id = auth.uid()))
  or (workspace = 'work' and public.is_org_member(org_id)
      and not public.has_org_role(org_id, array['viewer']::public.org_role[])
      and (project_id is null or public.can_read_project(project_id))));
create policy task_upd on public.tasks for update using (
  public.can_manage_task(id) or assignee_id = auth.uid()
  or exists (select 1 from public.task_collaborators c where c.task_id = tasks.id and c.user_id = auth.uid() and c.deleted_at is null));

-- Child tables of tasks inherit visibility from the task
do $$ declare t text; begin
  foreach t in array array['task_collaborators','task_checklist_items','task_dependencies','task_departments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy child_read on public.%I for select using (public.can_read_task(task_id))', t);
    execute format('create policy child_ins on public.%I for insert with check (public.can_read_task(task_id))', t);
    execute format('create policy child_upd on public.%I for update using (public.can_read_task(task_id))', t);
  end loop;
end $$;

-- Field-level governance for work tasks:
--  * assignees/collaborators who don't manage the task may only update progress fields
--  * only managers/creators may mark completed (team members submit "under_review")
create or replace function public.tg_task_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_manager boolean; k text; n jsonb; o jsonb;
  allowed text[] := array['status','actual_min','notes','sort_order','updated_at','version','server_seq','top_priority_on'];
begin
  if new.workspace = 'work' then
    if new.project_id is not null and not exists
       (select 1 from public.projects p where p.id = new.project_id and p.org_id = new.org_id) then
      raise exception 'Project belongs to a different organization' using errcode='23514';
    end if;
  else
    if new.project_id is not null and not exists
       (select 1 from public.projects p where p.id = new.project_id and p.owner_id = new.owner_id and p.workspace='personal') then
      raise exception 'Personal tasks can only use personal projects' using errcode='23514';
    end if;
  end if;
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    new.completed_at := coalesce(new.completed_at, clock_timestamp());
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  if tg_op = 'UPDATE' and new.workspace = 'work' and auth.uid() is not null then
    v_manager := public.is_org_admin(new.org_id) or old.owner_id = auth.uid()
                 or (old.project_id is not null and public.can_write_project(old.project_id));
    if not v_manager then
      n := to_jsonb(new); o := to_jsonb(old);
      for k in select jsonb_object_keys(n) loop
        if (n->k) is distinct from (o->k) and not (k = any(allowed)) and k <> 'completed_at' then
          raise exception 'Only the task manager can change field "%"', k using errcode='42501';
        end if;
      end loop;
      if new.status = 'completed' and old.status <> 'completed' then
        raise exception 'Submit the task for review; a manager approves completion' using errcode='42501';
      end if;
    end if;
  end if;
  if tg_op = 'UPDATE' and new.workspace <> old.workspace then
    raise exception 'A task cannot move between personal and work workspaces' using errcode='42501';
  end if;
  return new;
end $$;
create trigger task_rules before insert or update on public.tasks
  for each row execute function public.tg_task_rules();
select public.attach_audit('public.tasks');
select public.attach_audit('public.projects');

-- --------------------- Polymorphic entity visibility -------------------
create or replace function public.can_read_entity(p_type text, p_id uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return case p_type
    when 'task'        then public.can_read_task(p_id)
    when 'project'     then public.can_read_project(p_id)
    when 'npd_project' then public.can_read_npd(p_id)
    when 'meeting'     then public.can_read_meeting(p_id)
    else false end;
end $$;

-- ------------------------------ MEETINGS ------------------------------
create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  workspace public.workspace_kind not null default 'work',
  org_id uuid references public.organizations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  npd_project_id uuid,
  title text not null check (length(title) between 1 and 200),
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text,
  online_link text,
  agenda text,
  notes text,
  decisions text,
  status text not null default 'scheduled' check (status in ('scheduled','completed','cancelled')),
  series_key uuid,                         -- recurring series (e.g. R&D twice weekly)
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check ((workspace = 'personal' and org_id is null) or (workspace = 'work' and org_id is not null)),
  check (ends_at is null or ends_at >= starts_at)
);
select public.attach_sync('public.meetings');
create index on public.meetings (org_id, starts_at);

create table public.meeting_participants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  name text,
  email text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check (user_id is not null or name is not null)
);
select public.attach_sync('public.meeting_participants');
create index on public.meeting_participants (meeting_id);

create or replace function public.meeting_visible(p_id uuid, p_workspace public.workspace_kind, p_org uuid, p_owner uuid,
  p_project uuid, p_npd uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (p_workspace = 'personal' and p_owner = auth.uid())
      or (p_workspace = 'work' and public.is_org_member(p_org) and (
           public.is_org_admin(p_org) or p_owner = auth.uid()
           or exists (select 1 from public.meeting_participants x where x.meeting_id = p_id and x.user_id = auth.uid() and x.deleted_at is null)
           or (p_project is not null and public.can_read_project(p_project))
           or (p_npd is not null and public.can_read_npd(p_npd))))
$$;

create or replace function public.can_read_meeting(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select public.meeting_visible(m.id, m.workspace, m.org_id, m.owner_id, m.project_id, m.npd_project_id)
                     from public.meetings m where m.id = p_id), false)
$$;

create table public.meeting_action_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  title text not null check (length(title) between 1 and 300),
  responsible_id uuid references auth.users(id) on delete set null,
  due_date date,
  task_id uuid references public.tasks(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.meeting_action_items');
create index on public.meeting_action_items (meeting_id);

alter table public.meetings enable row level security;
create policy mt_read on public.meetings for select using (public.meeting_visible(id, workspace, org_id, owner_id, project_id, npd_project_id));
create policy mt_ins on public.meetings for insert with check (
  (workspace='personal' and owner_id = auth.uid())
  or (workspace='work' and public.is_org_member(org_id) and not public.has_org_role(org_id, array['viewer']::public.org_role[])));
create policy mt_upd on public.meetings for update using (
  owner_id = auth.uid() or (workspace='work' and public.is_org_admin(org_id)));
do $$ declare t text; begin
  foreach t in array array['meeting_participants','meeting_action_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy child_read on public.%I for select using (public.can_read_meeting(meeting_id))', t);
    execute format('create policy child_ins on public.%I for insert with check (public.can_read_meeting(meeting_id))', t);
    execute format('create policy child_upd on public.%I for update using (public.can_read_meeting(meeting_id))', t);
  end loop;
end $$;

-- ---------------------------- NOTIFICATIONS ---------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,   -- recipient
  org_id uuid references public.organizations(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.notifications');
alter table public.notifications enable row level security;
create policy notif_read on public.notifications for select using (owner_id = auth.uid());
create policy notif_upd  on public.notifications for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create table public.notification_outbox (
  id bigint generated always as identity primary key,
  notification_id uuid references public.notifications(id) on delete cascade,
  channel text not null check (channel in ('email','push')),
  recipient text not null,
  status text not null default 'pending' check (status in ('pending','sent','failed','skipped')),
  attempts int not null default 0,
  last_error text,
  created_at timestamptz not null default now()
);
alter table public.notification_outbox enable row level security;   -- service role only

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('ios','android','web')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.push_tokens');

-- Create an in-app notification (+ e-mail outbox row) for a recipient.
create or replace function public.notify(p_recipient uuid, p_org uuid, p_kind text, p_title text,
  p_body text, p_entity_type text, p_entity_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_email text; v_prefs jsonb;
begin
  if p_recipient is null then return; end if;
  insert into public.notifications(owner_id, org_id, kind, title, body, entity_type, entity_id)
  values (p_recipient, p_org, p_kind, p_title, p_body, p_entity_type, p_entity_id) returning id into v_id;
  select u.email, s.notification_prefs into v_email, v_prefs
    from auth.users u left join public.user_settings s on s.owner_id = u.id where u.id = p_recipient;
  if coalesce((v_prefs->>'email')::boolean, false) and v_email is not null then
    insert into public.notification_outbox(notification_id, channel, recipient) values (v_id, 'email', v_email);
  end if;
end $$;
revoke execute on function public.notify(uuid,uuid,text,text,text,text,uuid) from public, anon, authenticated;

-- Task assignment notification
create or replace function public.tg_task_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.workspace = 'work' and new.assignee_id is not null and new.assignee_id <> coalesce(auth.uid(), new.owner_id)
     and (tg_op = 'INSERT' or old.assignee_id is distinct from new.assignee_id) then
    perform public.notify(new.assignee_id, new.org_id, 'task_assigned', 'New task assigned: ' || new.title,
                          null, 'task', new.id);
  end if;
  if tg_op = 'UPDATE' and new.workspace = 'work' and new.due_date is distinct from old.due_date
     and new.assignee_id is not null and new.assignee_id <> auth.uid() then
    perform public.notify(new.assignee_id, new.org_id, 'deadline_changed', 'Deadline changed: ' || new.title,
                          coalesce(old.due_date::text,'none') || ' → ' || coalesce(new.due_date::text,'none'), 'task', new.id);
  end if;
  if tg_op = 'UPDATE' and new.status = 'under_review' and old.status <> 'under_review' and new.owner_id <> auth.uid() then
    perform public.notify(new.owner_id, new.org_id, 'review_requested', 'Ready for review: ' || new.title, null, 'task', new.id);
  end if;
  return new;
end $$;
create trigger task_notify after insert or update on public.tasks
  for each row execute function public.tg_task_notify();

-- Meeting action items → follow-up tasks (automation #8)
create or replace function public.tg_action_item_task() returns trigger
language plpgsql security definer set search_path = public as $$
declare m public.meetings; v_task uuid;
begin
  if new.task_id is not null then return new; end if;
  select * into m from public.meetings where id = new.meeting_id;
  insert into public.tasks(owner_id, workspace, org_id, project_id, npd_project_id, title, description,
                           assignee_id, due_date, status, priority)
  values (coalesce(auth.uid(), new.owner_id), m.workspace, m.org_id, m.project_id, m.npd_project_id, new.title,
          'Follow-up from meeting: ' || m.title,
          case when m.workspace = 'personal' then null else new.responsible_id end,
          new.due_date, 'todo', 'medium')
  returning id into v_task;
  new.task_id := v_task;
  return new;
end $$;
create trigger zz_action_item_task before insert on public.meeting_action_items
  for each row execute function public.tg_action_item_task();

-- ------------------------------ COMMENTS ------------------------------
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),              -- author
  org_id uuid references public.organizations(id) on delete cascade,
  entity_type text not null check (entity_type in ('task','project','npd_project','meeting')),
  entity_id uuid not null,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null check (length(body) between 1 and 10000),
  mentions uuid[] not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.comments');
create index on public.comments (entity_type, entity_id);
alter table public.comments enable row level security;
create policy cm_read on public.comments for select using (public.can_read_entity(entity_type, entity_id));
create policy cm_ins on public.comments for insert with check (public.can_read_entity(entity_type, entity_id));
create policy cm_upd on public.comments for update using (owner_id = auth.uid());

create or replace function public.tg_comment_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  foreach u in array new.mentions loop
    if u <> new.owner_id then
      perform public.notify(u, new.org_id, 'mention', 'You were mentioned in a comment', left(new.body, 200),
                            new.entity_type, new.entity_id);
    end if;
  end loop;
  return new;
end $$;
create trigger comment_notify after insert on public.comments
  for each row execute function public.tg_comment_notify();

-- ---------------------------- ATTACHMENTS -----------------------------
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),               -- uploader
  org_id uuid references public.organizations(id) on delete cascade,
  entity_type text not null check (entity_type in ('task','project','npd_project','meeting')),
  entity_id uuid not null,
  file_name text not null,
  storage_path text not null unique,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes between 0 and 52428800),
  category text not null default 'other',
  version_no int not null default 1 check (version_no >= 1),
  supersedes_id uuid references public.attachments(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.attachments');
create index on public.attachments (entity_type, entity_id);
alter table public.attachments enable row level security;
create policy at_read on public.attachments for select using (public.can_read_entity(entity_type, entity_id));
create policy at_ins on public.attachments for insert with check (public.can_read_entity(entity_type, entity_id));
create policy at_upd on public.attachments for update using (owner_id = auth.uid() or public.is_org_admin(org_id));
select public.attach_audit('public.attachments');

-- ----------------------------- AUTOMATIONS ----------------------------
create table public.automations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  org_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in (
    'npd_approved_create_tasks','npd_stage_notify_next','sample_notify_reviewers','task_overdue_notify',
    'approval_escalation','launch_checklist','forecast_refresh_planning','meeting_action_items')),
  is_enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (org_id, kind)
);
select public.attach_sync('public.automations');
alter table public.automations enable row level security;
create policy au_read on public.automations for select using (public.is_org_member(org_id));
create policy au_ins on public.automations for insert with check (public.is_org_admin(org_id));
create policy au_upd on public.automations for update using (public.is_org_admin(org_id));

create table public.automation_runs (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null,
  entity_type text, entity_id uuid,
  status text not null check (status in ('success','skipped','failed')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.automation_runs (org_id, created_at desc);
alter table public.automation_runs enable row level security;
create policy ar_read on public.automation_runs for select using (public.is_org_admin(org_id));

create or replace function public.automation_enabled(p_org uuid, p_kind text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_enabled from public.automations
                    where org_id = p_org and kind = p_kind and deleted_at is null), true)
$$;

create or replace function public.log_automation(p_org uuid, p_kind text, p_type text, p_id uuid,
  p_status text, p_details jsonb) returns void
language sql security definer set search_path = public as $$
  insert into public.automation_runs(org_id, kind, entity_type, entity_id, status, details)
  values (p_org, p_kind, p_type, p_id, p_status, coalesce(p_details,'{}'::jsonb))
$$;

-- Overdue-task sweep (call from a scheduled job: pg_cron or an edge cron)
create or replace function public.run_overdue_sweep() returns int
language plpgsql security definer set search_path = public as $$
declare t record; n int := 0;
begin
  for t in select * from public.tasks
            where workspace='work' and deleted_at is null and due_date < current_date
              and status not in ('completed','cancelled') and assignee_id is not null
              and public.automation_enabled(org_id, 'task_overdue_notify')
              and not exists (select 1 from public.notifications x where x.entity_id = tasks.id
                               and x.kind = 'task_overdue' and x.created_at::date = current_date) loop
    perform public.notify(t.assignee_id, t.org_id, 'task_overdue', 'Overdue: ' || t.title,
                          'Was due ' || t.due_date::text, 'task', t.id);
    perform public.log_automation(t.org_id, 'task_overdue_notify', 'task', t.id, 'success', '{}');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.run_overdue_sweep() from public, anon, authenticated;
