-- =====================================================================
-- LIFE PLANNER 2.0 — 0004 NPD MANAGEMENT
-- Decision 2: the 10 stages are FIXED. Stage rows are read-only reference
-- data; transitions are enforced by trigger (forward one step, gates met).
-- Approvals are insert-only; approved formulations/costings are locked.
-- =====================================================================
set check_function_bodies = off;

create table public.npd_stages (
  stage smallint primary key check (stage between 1 and 10),
  code  text not null unique,
  name  text not null
);
insert into public.npd_stages values
 (1,'idea_generation','Idea Generation'),
 (2,'initial_evaluation','Initial Evaluation'),
 (3,'project_initiation','Project Initiation'),
 (4,'product_development','Product Development'),
 (5,'sample_testing','Sample Development and Testing'),
 (6,'cross_functional_review','Cross-Functional Review'),
 (7,'final_approval','Final Approval'),
 (8,'commercial_preparation','Commercial Preparation'),
 (9,'market_launch','Market Launch'),
 (10,'post_launch_evaluation','Post-Launch Evaluation');
alter table public.npd_stages enable row level security;
create policy stages_read on public.npd_stages for select using (true);
-- no write policies + trigger: nobody (not even the owner) can rename/reorder/delete
create or replace function public.tg_block_write() returns trigger language plpgsql as $$
begin raise exception '% is immutable', tg_table_name using errcode='42501'; end $$;
create trigger stages_immutable before insert or update or delete on public.npd_stages
  for each statement execute function public.tg_block_write();

-- ------------------------------ PROJECTS ------------------------------
create table public.npd_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),            -- idea submitter
  org_id uuid not null references public.organizations(id) on delete cascade,
  stage smallint not null default 1 references public.npd_stages(stage),
  status text not null default 'active' check (status in ('active','on_hold','cancelled','launched','completed')),
  -- Stage 1: idea
  name text not null check (length(name) between 1 and 200),
  category text,
  description text,
  business_opportunity text,
  target_customer text,
  target_market text,
  customer_problem text,
  competitor_products text,
  expected_price_minor bigint check (expected_price_minor is null or expected_price_minor >= 0),
  est_cost_minor bigint check (est_cost_minor is null or est_cost_minor >= 0),
  currency char(3) not null default 'EGP',
  expected_volume numeric(14,2),
  volume_unit text,
  strategic_importance text not null default 'medium' check (strategic_importance in ('low','medium','high','critical')),
  submitted_at timestamptz not null default now(),
  -- Stage 3: initiation (controlled)
  project_code text,
  project_owner_id uuid references auth.users(id) on delete set null,
  direct_manager_id uuid references auth.users(id) on delete set null,
  first_presentation_date date,
  official_start_date date,
  target_launch_date date,
  -- Stage 8-9: commercial (controlled)
  final_product_name text,
  product_code text,
  barcode text,
  launch_date date,
  cc_user_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.npd_projects');
create unique index npd_code_unique on public.npd_projects (org_id, project_code) where project_code is not null;
create unique index npd_product_code_unique on public.npd_projects (org_id, product_code) where product_code is not null;
create index on public.npd_projects (org_id, stage);

alter table public.tasks add constraint tasks_npd_fk foreign key (npd_project_id) references public.npd_projects(id) on delete set null;
alter table public.meetings add constraint meetings_npd_fk foreign key (npd_project_id) references public.npd_projects(id) on delete set null;
alter table public.comments drop constraint comments_entity_type_check;
alter table public.comments add check (entity_type in ('task','project','npd_project','meeting','npd_sample'));
alter table public.attachments drop constraint attachments_entity_type_check;
alter table public.attachments add check (entity_type in ('task','project','npd_project','meeting','npd_sample'));

create table public.npd_project_members (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.npd_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  department_id uuid references public.departments(id) on delete set null,
  role text not null default 'contributor' check (role in ('lead','contributor','reviewer','viewer')),
  notify boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (project_id, user_id)
);
select public.attach_sync('public.npd_project_members');
create index on public.npd_project_members (user_id);

create table public.npd_project_departments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.npd_projects(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  responsibilities text,
  due_date date,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (project_id, department_id)
);
select public.attach_sync('public.npd_project_departments');

-- --------------------------- ACCESS HELPERS ---------------------------
create or replace function public.npd_visible(p_id uuid, p_org uuid, p_owner uuid, p_project_owner uuid,
  p_direct_manager uuid, p_cc uuid[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_org_member(p_org) and (
      public.is_org_admin(p_org) or p_owner = auth.uid() or p_project_owner = auth.uid()
      or p_direct_manager = auth.uid() or auth.uid() = any(p_cc)
      or exists (select 1 from public.npd_project_members m where m.project_id = p_id and m.user_id = auth.uid() and m.deleted_at is null)
      or exists (select 1 from public.npd_project_departments d where d.project_id = p_id and d.deleted_at is null
                  and d.department_id = any(public.my_department_ids(p_org))))
$$;

create or replace function public.can_read_npd(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select public.npd_visible(p.id, p.org_id, p.owner_id, p.project_owner_id, p.direct_manager_id, p.cc_user_ids)
                     from public.npd_projects p where p.id = p_id), false)
$$;

create or replace function public.can_write_npd(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.npd_projects p where p.id = p_id
    and public.is_org_member(p.org_id)
    and not public.has_org_role(p.org_id, array['viewer']::public.org_role[]) and (
      public.is_org_admin(p.org_id) or p.project_owner_id = auth.uid() or (p.owner_id = auth.uid() and p.stage <= 2)
      or exists (select 1 from public.npd_project_members m where m.project_id = p.id and m.user_id = auth.uid()
                  and m.role in ('lead','contributor') and m.deleted_at is null)
      or exists (select 1 from public.npd_project_departments d where d.project_id = p.id and d.deleted_at is null
                  and d.department_id = any(public.my_department_ids(p.org_id)))))
$$;

create or replace function public.can_govern_npd(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.npd_projects p where p.id = p_id and public.is_org_member(p.org_id)
    and (public.is_org_admin(p.org_id) or p.project_owner_id = auth.uid()
         or exists (select 1 from public.npd_project_members m where m.project_id = p.id
                     and m.user_id = auth.uid() and m.role = 'lead' and m.deleted_at is null)))
$$;

alter table public.npd_projects enable row level security;
create policy npd_read on public.npd_projects for select using (public.npd_visible(id, org_id, owner_id, project_owner_id, direct_manager_id, cc_user_ids));
create policy npd_ins on public.npd_projects for insert with check (
  public.is_org_member(org_id) and not public.has_org_role(org_id, array['viewer']::public.org_role[]) and stage = 1);
create policy npd_upd on public.npd_projects for update using (public.can_write_npd(id));

alter table public.npd_project_members enable row level security;
create policy npm_read on public.npd_project_members for select using (public.can_read_npd(project_id));
create policy npm_ins on public.npd_project_members for insert with check (public.can_govern_npd(project_id));
create policy npm_upd on public.npd_project_members for update using (public.can_govern_npd(project_id));
alter table public.npd_project_departments enable row level security;
create policy npdd_read on public.npd_project_departments for select using (public.can_read_npd(project_id));
create policy npdd_ins on public.npd_project_departments for insert with check (public.can_govern_npd(project_id));
create policy npdd_upd on public.npd_project_departments for update using (public.can_govern_npd(project_id));

-- ------------------- CONFIGURABLE CONTENT INSIDE STAGES -----------------
create table public.npd_stage_requirements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  org_id uuid not null references public.organizations(id) on delete cascade,
  stage smallint not null references public.npd_stages(stage),
  kind text not null check (kind in ('approval','document','checklist')),
  code text not null,
  label text not null,
  department_id uuid references public.departments(id) on delete set null,
  is_mandatory boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (org_id, stage, code)
);
select public.attach_sync('public.npd_stage_requirements');
alter table public.npd_stage_requirements enable row level security;
create policy req_read on public.npd_stage_requirements for select using (public.is_org_member(org_id));
create policy req_ins on public.npd_stage_requirements for insert with check (public.is_org_admin(org_id));
create policy req_upd on public.npd_stage_requirements for update using (public.is_org_admin(org_id));

create table public.npd_task_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  org_id uuid not null references public.organizations(id) on delete cascade,
  stage smallint not null references public.npd_stages(stage),
  kind text not null default 'task' check (kind in ('task','checklist')),
  title text not null,
  department_id uuid references public.departments(id) on delete set null,
  offset_days int not null default 7 check (offset_days between 0 and 365),
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.npd_task_templates');
alter table public.npd_task_templates enable row level security;
create policy tt_read on public.npd_task_templates for select using (public.is_org_member(org_id));
create policy tt_ins on public.npd_task_templates for insert with check (public.is_org_admin(org_id));
create policy tt_upd on public.npd_task_templates for update using (public.is_org_admin(org_id));

create table public.npd_checklist_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.npd_projects(id) on delete cascade,
  stage smallint not null references public.npd_stages(stage),
  requirement_id uuid references public.npd_stage_requirements(id) on delete set null,
  label text not null,
  assigned_to uuid references auth.users(id) on delete set null,
  due_date date,
  is_done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.npd_checklist_items');
create index on public.npd_checklist_items (project_id, stage);

create table public.npd_stage_plan (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.npd_projects(id) on delete cascade,
  stage smallint not null references public.npd_stages(stage),
  planned_start date, planned_end date,
  actual_start timestamptz, actual_end timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (project_id, stage),
  check (planned_end is null or planned_start is null or planned_end >= planned_start)
);
select public.attach_sync('public.npd_stage_plan');

create table public.npd_stage_data (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.npd_projects(id) on delete cascade,
  stage smallint not null references public.npd_stages(stage),
  section text not null check (section ~ '^[a-z_]{2,40}$'),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (project_id, stage, section)
);
select public.attach_sync('public.npd_stage_data');

create table public.npd_stage_history (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.npd_projects(id) on delete cascade,
  from_stage smallint, to_stage smallint not null,
  note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.npd_stage_history');
create trigger history_immutable before update or delete on public.npd_stage_history
  for each row execute function public.tg_block_write();

create table public.npd_risks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.npd_projects(id) on delete cascade,
  title text not null,
  description text,
  probability smallint not null default 3 check (probability between 1 and 5),
  impact smallint not null default 3 check (impact between 1 and 5),
  mitigation text,
  risk_owner_id uuid references auth.users(id) on delete set null,
  status text not null default 'open' check (status in ('open','mitigating','closed')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.npd_risks');

-- ---------------------- FORMULATIONS (R&D) ----------------------------
create table public.npd_formulations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.npd_projects(id) on delete cascade,
  version_no int not null check (version_no >= 1),
  name text not null,
  batch_size numeric(14,4) not null default 1 check (batch_size > 0),
  batch_unit text not null default 'kg',
  status text not null default 'draft' check (status in ('draft','submitted','approved','superseded','rejected')),
  rnd_engineer_id uuid references auth.users(id) on delete set null,
  notes text,
  approved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (project_id, version_no)
);
select public.attach_sync('public.npd_formulations');

create table public.npd_formulation_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  formulation_id uuid not null references public.npd_formulations(id) on delete cascade,
  ingredient text not null,
  specification text,
  quantity numeric(14,4) not null check (quantity > 0),
  unit text not null,
  unit_cost_minor bigint check (unit_cost_minor is null or unit_cost_minor >= 0),
  sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.npd_formulation_items');
create index on public.npd_formulation_items (formulation_id);

-- ------------------------------ SAMPLES -------------------------------
create table public.npd_samples (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.npd_projects(id) on delete cascade,
  sample_code text not null,
  version_no int not null check (version_no >= 1),
  sample_date date not null default current_date,
  formulation_id uuid references public.npd_formulations(id) on delete set null,
  ingredients text,
  cost_minor bigint check (cost_minor is null or cost_minor >= 0),
  currency char(3) not null default 'EGP',
  test_results jsonb not null default '{}'::jsonb,
  feedback text,
  quality_evaluation text,
  status text not null default 'draft' check (status in ('draft','submitted','approved','rejected','changes_requested')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (project_id, version_no)
);
select public.attach_sync('public.npd_samples');

-- ------------------------------ COSTING -------------------------------
create table public.npd_costings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.npd_projects(id) on delete cascade,
  version_no int not null check (version_no >= 1),
  kind text not null default 'estimated' check (kind in ('estimated','actual')),
  status text not null default 'draft' check (status in ('draft','submitted','approved','superseded','rejected')),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  output_qty numeric(14,4) not null default 1 check (output_qty > 0),   -- units produced by the cost base
  output_unit text not null default 'unit',
  selling_price_minor bigint check (selling_price_minor is null or selling_price_minor >= 0),
  notes text,
  approved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  unique (project_id, version_no)
);
select public.attach_sync('public.npd_costings');

create table public.npd_costing_lines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  costing_id uuid not null references public.npd_costings(id) on delete cascade,
  category text not null check (category in
    ('raw_material','ingredient','packaging','direct_labor','manufacturing','overhead','logistics','other')),
  label text not null,
  quantity numeric(14,4) not null default 1 check (quantity > 0),
  unit text not null default 'unit',
  unit_cost_minor bigint not null check (unit_cost_minor >= 0),
  is_variable boolean not null default true,     -- for contribution margin
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.npd_costing_lines');
create index on public.npd_costing_lines (costing_id);

-- -------------------------- FORECAST & STOCK --------------------------
create table public.npd_forecasts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.npd_projects(id) on delete cascade,
  period_start date not null, period_end date not null,
  channel text not null default 'all',
  quantity numeric(14,4) not null check (quantity >= 0),
  unit text not null,
  expected_revenue_minor bigint check (expected_revenue_minor is null or expected_revenue_minor >= 0),
  currency char(3) not null default 'EGP',
  actual_quantity numeric(14,4) check (actual_quantity is null or actual_quantity >= 0),
  actual_revenue_minor bigint,
  status text not null default 'draft' check (status in ('draft','submitted','approved','rejected','changes_requested')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check (period_end >= period_start)
);
select public.attach_sync('public.npd_forecasts');

create table public.stock_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  org_id uuid not null references public.organizations(id) on delete cascade,
  item_name text not null,
  item_kind text not null check (item_kind in ('finished_good','raw_material','packaging')),
  project_id uuid references public.npd_projects(id) on delete set null,
  sku text,
  unit text not null,
  qty_available numeric(14,4) not null default 0 check (qty_available >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.stock_items');
alter table public.stock_items enable row level security;
create policy st_read on public.stock_items for select using (public.is_org_member(org_id));
create policy st_ins on public.stock_items for insert with check (public.is_org_admin(org_id)
  or public.has_org_role(org_id, array['project_manager','department_collaborator']::public.org_role[]));
create policy st_upd on public.stock_items for update using (public.is_org_admin(org_id)
  or public.has_org_role(org_id, array['project_manager','department_collaborator']::public.org_role[]));

create table public.unit_conversions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  org_id uuid not null references public.organizations(id) on delete cascade,
  item_name text,                          -- null = applies to all items
  from_unit text not null, to_unit text not null,
  factor numeric(18,8) not null check (factor > 0),   -- 1 from_unit = factor to_unit
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check (from_unit <> to_unit)
);
select public.attach_sync('public.unit_conversions');
alter table public.unit_conversions enable row level security;
create policy uc_read on public.unit_conversions for select using (public.is_org_member(org_id));
create policy uc_ins on public.unit_conversions for insert with check (public.is_org_admin(org_id));
create policy uc_upd on public.unit_conversions for update using (public.is_org_admin(org_id));

create table public.npd_performance (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid not null references public.npd_projects(id) on delete cascade,
  period_start date not null, period_end date not null,
  sales_qty numeric(14,4) not null default 0,
  unit text not null,
  revenue_minor bigint not null default 0,
  cogs_minor bigint,
  currency char(3) not null default 'EGP',
  complaints int not null default 0 check (complaints >= 0),
  returns_qty numeric(14,4) not null default 0,
  customer_feedback text,
  production_issues text,
  market_acceptance smallint check (market_acceptance between 1 and 5),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check (period_end >= period_start)
);
select public.attach_sync('public.npd_performance');

-- RLS for project child tables (read: can_read_npd, write: can_write_npd)
do $$ declare t text; begin
  foreach t in array array['npd_checklist_items','npd_stage_plan','npd_stage_data','npd_risks',
                           'npd_formulations','npd_samples','npd_costings','npd_forecasts','npd_performance'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy npd_child_read on public.%I for select using (public.can_read_npd(project_id))', t);
    execute format('create policy npd_child_ins on public.%I for insert with check (public.can_write_npd(project_id))', t);
    execute format('create policy npd_child_upd on public.%I for update using (public.can_write_npd(project_id))', t);
    perform public.attach_audit(format('public.%I', t)::regclass);
  end loop;
end $$;
alter table public.npd_stage_history enable row level security;
create policy hist_read on public.npd_stage_history for select using (public.can_read_npd(project_id));
-- (no insert policy: only the stage trigger writes history)

alter table public.npd_formulation_items enable row level security;
create policy fi_read on public.npd_formulation_items for select using (
  exists (select 1 from public.npd_formulations f where f.id = formulation_id and public.can_read_npd(f.project_id)));
create policy fi_ins on public.npd_formulation_items for insert with check (
  exists (select 1 from public.npd_formulations f where f.id = formulation_id and public.can_write_npd(f.project_id)));
create policy fi_upd on public.npd_formulation_items for update using (
  exists (select 1 from public.npd_formulations f where f.id = formulation_id and public.can_write_npd(f.project_id)));
alter table public.npd_costing_lines enable row level security;
create policy cl_read on public.npd_costing_lines for select using (
  exists (select 1 from public.npd_costings c where c.id = costing_id and public.can_read_npd(c.project_id)));
create policy cl_ins on public.npd_costing_lines for insert with check (
  exists (select 1 from public.npd_costings c where c.id = costing_id and public.can_write_npd(c.project_id)));
create policy cl_upd on public.npd_costing_lines for update using (
  exists (select 1 from public.npd_costings c where c.id = costing_id and public.can_write_npd(c.project_id)));
select public.attach_audit('public.npd_projects');
select public.attach_audit('public.npd_formulation_items');
select public.attach_audit('public.npd_costing_lines');

-- ---------------------------- LOCKING RULES ---------------------------
-- Approved/superseded formulations & costings are frozen. Status moves only
-- through the approval engine (definer context), never by direct client write.
create or replace function public.tg_lock_versioned() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and old.status in ('approved','superseded') then
    if current_user in ('authenticated','anon') then
      raise exception '% v% is % and locked; create a new version', tg_table_name, old.version_no, old.status using errcode='42501';
    end if;
    if new.status not in ('approved','superseded') then
      raise exception 'An approved record cannot be reopened' using errcode='42501';
    end if;
  end if;
  if current_user in ('authenticated','anon') and new.status in ('approved','rejected','changes_requested','superseded')
     and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    raise exception 'Status "%" can only be set by an approval decision', new.status using errcode='42501';
  end if;
  return new;
end $$;
create trigger lock_versioned before insert or update on public.npd_formulations for each row execute function public.tg_lock_versioned();
create trigger lock_versioned before insert or update on public.npd_costings     for each row execute function public.tg_lock_versioned();

create or replace function public.tg_lock_status_only() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated','anon') and new.status in ('approved','rejected','changes_requested')
     and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    raise exception 'Status "%" can only be set by an approval decision', new.status using errcode='42501';
  end if;
  if tg_op='UPDATE' and old.status = 'approved' and current_user in ('authenticated','anon')
     and (to_jsonb(new) - array['actual_quantity','actual_revenue_minor','updated_at','version','server_seq'])
         is distinct from (to_jsonb(old) - array['actual_quantity','actual_revenue_minor','updated_at','version','server_seq']) then
    raise exception 'Approved % is locked (only actuals may be recorded)', tg_table_name using errcode='42501';
  end if;
  return new;
end $$;
create trigger lock_status before insert or update on public.npd_samples   for each row execute function public.tg_lock_status_only();
create trigger lock_status before insert or update on public.npd_forecasts for each row execute function public.tg_lock_status_only();

create or replace function public.tg_lock_children() returns trigger
language plpgsql as $$
declare v_status text;
begin
  execute format('select status from public.%I where id = $1', tg_argv[0])
     into v_status using (to_jsonb(coalesce(new, old))->>tg_argv[1])::uuid;
  if v_status in ('approved','superseded') then
    raise exception 'Parent % is % and locked', tg_argv[0], v_status using errcode='42501';
  end if;
  return coalesce(new, old);
end $$;
create trigger lock_children before insert or update or delete on public.npd_formulation_items
  for each row execute function public.tg_lock_children('npd_formulations','formulation_id');
create trigger lock_children before insert or update or delete on public.npd_costing_lines
  for each row execute function public.tg_lock_children('npd_costings','costing_id');

-- ------------------------------ APPROVALS -----------------------------
create table public.npd_approval_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),                   -- requester
  org_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.npd_projects(id) on delete cascade,
  stage smallint not null references public.npd_stages(stage),
  requirement_id uuid references public.npd_stage_requirements(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  approver_id uuid references auth.users(id) on delete set null,      -- null = any authorized dept approver
  subject_type text not null default 'stage_gate'
    check (subject_type in ('stage_gate','sample','formulation','costing','forecast')),
  subject_id uuid,
  title text not null,
  due_at timestamptz,
  status text not null default 'pending' check (status in ('pending','approved','rejected','changes_requested','withdrawn')),
  decided_at timestamptz,
  escalated_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.npd_approval_requests');
create index on public.npd_approval_requests (project_id, stage);
create unique index one_open_request on public.npd_approval_requests (project_id, requirement_id)
  where status = 'pending' and requirement_id is not null and deleted_at is null;
create unique index one_open_subject on public.npd_approval_requests (subject_type, subject_id)
  where status = 'pending' and subject_id is not null and deleted_at is null;

create table public.npd_approval_decisions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),                   -- decided_by
  request_id uuid not null references public.npd_approval_requests(id) on delete restrict,
  decision text not null check (decision in ('approved','rejected','changes_requested')),
  comments text,
  evidence_attachment_ids uuid[] not null default '{}',
  client_decided_at timestamptz,                                      -- when tapped offline
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_sync('public.npd_approval_decisions');
create trigger decisions_immutable before update or delete on public.npd_approval_decisions
  for each row execute function public.tg_block_write();

alter table public.npd_approval_requests enable row level security;
create policy apr_read on public.npd_approval_requests for select using (public.can_read_npd(project_id));
create policy apr_ins on public.npd_approval_requests for insert with check (public.can_write_npd(project_id));
create policy apr_upd on public.npd_approval_requests for update using (owner_id = auth.uid() or public.is_org_admin(org_id));
alter table public.npd_approval_decisions enable row level security;
create policy apd_read on public.npd_approval_decisions for select using (
  exists (select 1 from public.npd_approval_requests r where r.id = request_id and public.can_read_npd(r.project_id)));
create policy apd_ins on public.npd_approval_decisions for insert with check (
  exists (select 1 from public.npd_approval_requests r where r.id = request_id and public.can_read_npd(r.project_id)));

create or replace function public.tg_request_guard() returns trigger
language plpgsql security invoker as $$
begin
  if tg_op = 'INSERT' then
    if current_user in ('authenticated','anon') and new.status <> 'pending' then
      raise exception 'New approval requests must be pending' using errcode='42501';
    end if;
    select org_id into new.org_id from public.npd_projects where id = new.project_id;
    return new;
  end if;
  if current_user in ('authenticated','anon') then
    if new.status is distinct from old.status and not (old.status = 'pending' and new.status = 'withdrawn' and old.owner_id = auth.uid()) then
      raise exception 'Approval status changes only through a recorded decision' using errcode='42501';
    end if;
    if old.status <> 'pending' and (to_jsonb(new) - array['updated_at','version','server_seq'])
                                   is distinct from (to_jsonb(old) - array['updated_at','version','server_seq']) then
      raise exception 'A decided approval request is immutable' using errcode='42501';
    end if;
    if new.project_id <> old.project_id or new.stage <> old.stage or new.subject_id is distinct from old.subject_id then
      raise exception 'Approval scope cannot be changed' using errcode='42501';
    end if;
  end if;
  return new;
end $$;
create trigger request_guard before insert or update on public.npd_approval_requests
  for each row execute function public.tg_request_guard();
select public.attach_audit('public.npd_approval_requests');
select public.attach_audit('public.npd_approval_decisions');

-- Recipients for NPD project communications: owner, direct manager, marketing
-- (default CC), members with notify=true, and configured CC users.
create or replace function public.npd_recipients(p_project uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct u from (
    select p.project_owner_id u from public.npd_projects p where p.id = p_project
    union all select p.direct_manager_id from public.npd_projects p where p.id = p_project
    union all select unnest(p.cc_user_ids) from public.npd_projects p where p.id = p_project
    union all select m.user_id from public.npd_project_members m where m.project_id = p_project and m.notify and m.deleted_at is null
    union all select om.user_id from public.npd_projects p
               join public.departments d on d.org_id = p.org_id and d.code = 'MKT' and d.is_active
               join public.org_members om on om.department_id = d.id and om.status='active' and om.deleted_at is null
              where p.id = p_project
  ) x where u is not null
$$;

create or replace function public.tg_decision_apply() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.npd_approval_requests; v_role public.org_role; v_org public.organizations; v_dept_code text;
  v_actor uuid := coalesce(auth.uid(), new.owner_id);
begin
  new.owner_id := v_actor;
  select * into r from public.npd_approval_requests where id = new.request_id for update;
  if r.id is null or r.deleted_at is not null then raise exception 'Approval request not found' using errcode='P0002'; end if;
  if r.status <> 'pending' then
    raise exception 'Approval request is already % — decisions are final', r.status using errcode='42501';
  end if;
  select * into v_org from public.organizations where id = r.org_id;
  v_role := public.org_role_of(r.org_id);
  select code into v_dept_code from public.departments where id = r.department_id;

  -- 1) authorization
  if r.approver_id is not null then
    if r.approver_id <> v_actor then
      raise exception 'Only the designated approver can decide this request' using errcode='42501';
    end if;
  elsif v_dept_code = 'MGT' or r.department_id is null then
    if v_role not in ('owner','manager') then
      raise exception 'Management approval requires an owner or manager' using errcode='42501';
    end if;
  elsif not (v_role in ('owner','manager')
             or (v_role in ('project_manager','department_collaborator')
                 and r.department_id = any(public.my_department_ids(r.org_id)))) then
    raise exception 'You are not authorized to approve for this department' using errcode='42501';
  end if;
  -- 2) self-approval
  if v_actor = r.owner_id and not v_org.allow_self_approval then
    raise exception 'Self-approval is not allowed (enable it in organization settings)' using errcode='42501';
  end if;
  -- 3) reasons for negative decisions
  if new.decision <> 'approved' and coalesce(length(trim(new.comments)),0) < 3 then
    raise exception 'A reason is required to reject or request changes' using errcode='23514';
  end if;

  update public.npd_approval_requests set status = new.decision, decided_at = clock_timestamp() where id = r.id;

  if r.subject_type = 'sample' then
    update public.npd_samples set status = new.decision where id = r.subject_id;
  elsif r.subject_type = 'forecast' then
    update public.npd_forecasts set status = new.decision where id = r.subject_id;
  elsif r.subject_type in ('formulation','costing') then
    if new.decision = 'approved' then
      execute format('update public.%I set status = ''superseded'' where project_id = $1 and status = ''approved'' and id <> $2',
                     'npd_' || r.subject_type || 's') using r.project_id, r.subject_id;
      execute format('update public.%I set status = ''approved'', approved_at = clock_timestamp() where id = $1',
                     'npd_' || r.subject_type || 's') using r.subject_id;
    else
      execute format('update public.%I set status = $2 where id = $1', 'npd_' || r.subject_type || 's')
        using r.subject_id, case when new.decision = 'rejected' then 'rejected' else 'draft' end;
    end if;
  end if;

  perform public.notify(r.owner_id, r.org_id, 'approval_' || new.decision,
          'Approval ' || replace(new.decision,'_',' ') || ': ' || r.title, new.comments, 'npd_project', r.project_id);
  return new;
end $$;
create trigger decision_apply before insert on public.npd_approval_decisions
  for each row execute function public.tg_decision_apply();

-- Notify approvers when a request is created
create or replace function public.tg_request_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  for u in
    select coalesce(new.approver_id, om.user_id) from public.org_members om
     where om.org_id = new.org_id and om.status = 'active' and om.deleted_at is null
       and (new.approver_id is not null and om.user_id = new.approver_id
            or new.approver_id is null and (om.role in ('owner','manager')
               or (new.department_id is not null and om.department_id = new.department_id
                   and om.role in ('project_manager','department_collaborator'))))
  loop
    if u <> new.owner_id then
      perform public.notify(u, new.org_id, 'approval_requested', 'Approval requested: ' || new.title, null, 'npd_project', new.project_id);
    end if;
  end loop;
  return new;
end $$;
create trigger request_notify after insert on public.npd_approval_requests
  for each row execute function public.tg_request_notify();

-- Sample submitted → notify reviewers (automation #3)
create or replace function public.tg_sample_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid; v_org uuid;
begin
  if new.status = 'submitted' and (tg_op = 'INSERT' or old.status <> 'submitted') then
    select org_id into v_org from public.npd_projects where id = new.project_id;
    if not public.automation_enabled(v_org, 'sample_notify_reviewers') then return new; end if;
    for u in select user_id from public.npd_project_members where project_id = new.project_id
              and role in ('lead','reviewer') and deleted_at is null
             union select r from public.npd_recipients(new.project_id) r loop
      if u <> coalesce(auth.uid(), new.owner_id) then
        perform public.notify(u, v_org, 'sample_submitted', 'Sample ' || new.sample_code || ' v' || new.version_no || ' submitted',
                              null, 'npd_project', new.project_id);
      end if;
    end loop;
    perform public.log_automation(v_org, 'sample_notify_reviewers', 'npd_sample', new.id, 'success', '{}');
  end if;
  return new;
end $$;
create trigger sample_notify after insert or update on public.npd_samples
  for each row execute function public.tg_sample_notify();

-- ---------------------------- STAGE MACHINE ---------------------------
-- Returns the list of unmet exit criteria for the project's CURRENT stage.
create or replace function public.npd_gate_blockers(p_project uuid) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare p public.npd_projects; b text[] := '{}'; req record;
begin
  select * into p from public.npd_projects where id = p_project;
  if p.id is null then return array['Project not found']; end if;

  if p.stage = 1 then
    if coalesce(p.description,'') = '' then b := array_append(b, 'Product description is required'); end if;
    if coalesce(p.category,'') = '' then b := array_append(b, 'Product category is required'); end if;
  elsif p.stage = 3 then
    if p.project_code is null then b := array_append(b, 'Official project code is required'); end if;
    if p.project_owner_id is null then b := array_append(b, 'Project owner must be assigned'); end if;
    if p.official_start_date is null and p.first_presentation_date is null then
      b := array_append(b, 'Official start date or first formal presentation date is required'); end if;
    if not exists (select 1 from public.npd_project_departments d where d.project_id = p.id and d.deleted_at is null) then
      b := array_append(b, 'At least one participating department is required'); end if;
  elsif p.stage = 5 then
    if not exists (select 1 from public.npd_samples s where s.project_id = p.id and s.status = 'approved' and s.deleted_at is null) then
      b := array_append(b, 'At least one approved sample is required'); end if;
  elsif p.stage = 7 then
    if not exists (select 1 from public.npd_formulations f where f.project_id = p.id and f.status = 'approved' and f.deleted_at is null) then
      b := array_append(b, 'An approved final formulation is required'); end if;
    if not exists (select 1 from public.npd_costings c where c.project_id = p.id and c.status = 'approved' and c.deleted_at is null) then
      b := array_append(b, 'An approved final costing is required'); end if;
  elsif p.stage = 8 then
    if p.final_product_name is null then b := array_append(b, 'Final product name is required'); end if;
    if p.product_code is null then b := array_append(b, 'Product code is required'); end if;
    if p.barcode is null then b := array_append(b, 'Barcode is required'); end if;
    if p.launch_date is null then b := array_append(b, 'Official launch date is required'); end if;
    if not exists (select 1 from public.npd_forecasts f where f.project_id = p.id and f.status='approved' and f.deleted_at is null) then
      b := array_append(b, 'An approved sales forecast is required'); end if;
  elsif p.stage = 9 then
    if p.launch_date is null or p.launch_date > current_date then b := array_append(b, 'Product must be launched (launch date reached)'); end if;
  elsif p.stage = 10 then
    b := array_append(b, 'Post-Launch Evaluation is the final stage');
  end if;

  for req in select * from public.npd_stage_requirements
              where org_id = p.org_id and stage = p.stage and is_mandatory and deleted_at is null order by sort_order loop
    if req.kind = 'approval' and not exists (select 1 from public.npd_approval_requests a
         where a.project_id = p.id and a.requirement_id = req.id and a.status = 'approved' and a.deleted_at is null) then
      b := array_append(b, ('Approval pending: ' || req.label));
    elsif req.kind = 'checklist' and exists (select 1 from public.npd_checklist_items c
         where c.project_id = p.id and c.requirement_id = req.id and not c.is_done and c.deleted_at is null) then
      b := array_append(b, ('Checklist incomplete: ' || req.label));
    elsif req.kind = 'checklist' and not exists (select 1 from public.npd_checklist_items c
         where c.project_id = p.id and c.requirement_id = req.id and c.deleted_at is null) then
      b := array_append(b, ('Checklist missing: ' || req.label));
    elsif req.kind = 'document' and not exists (select 1 from public.attachments a
         where a.entity_type = 'npd_project' and a.entity_id = p.id and a.category = req.code and a.deleted_at is null) then
      b := array_append(b, ('Document missing: ' || req.label));
    end if;
  end loop;
  return b;
end $$;

-- Instantiate checklist items + tasks from templates for a stage (automations #1 and #6)
create or replace function public.npd_enter_stage(p public.npd_projects, p_stage smallint) returns void
language plpgsql security definer set search_path = public as $$
declare t record; req record; n int := 0; v_actor uuid := coalesce(auth.uid(), p.owner_id);
begin
  for req in select * from public.npd_stage_requirements
              where org_id = p.org_id and stage = p_stage and kind = 'checklist' and deleted_at is null loop
    insert into public.npd_checklist_items(owner_id, project_id, stage, requirement_id, label)
    values (v_actor, p.id, p_stage, req.id, req.label);
  end loop;
  if (p_stage = 3 and public.automation_enabled(p.org_id, 'npd_approved_create_tasks'))
     or (p_stage = 9 and public.automation_enabled(p.org_id, 'launch_checklist'))
     or p_stage not in (3, 9) then
    for t in select * from public.npd_task_templates
              where org_id = p.org_id and stage = p_stage and is_active and deleted_at is null loop
      if t.kind = 'task' then
        insert into public.tasks(owner_id, workspace, org_id, npd_project_id, npd_stage, title, due_date, priority, status)
        values (v_actor, 'work', p.org_id, p.id, p_stage, t.title, current_date + t.offset_days, 'high', 'todo');
      else
        insert into public.npd_checklist_items(owner_id, project_id, stage, label, due_date)
        values (v_actor, p.id, p_stage, t.title, current_date + t.offset_days);
      end if;
      n := n + 1;
    end loop;
    if n > 0 then
      perform public.log_automation(p.org_id, case p_stage when 3 then 'npd_approved_create_tasks'
                                     when 9 then 'launch_checklist' else 'npd_stage_notify_next' end,
                                    'npd_project', p.id, 'success', jsonb_build_object('stage', p_stage, 'items', n));
    end if;
  end if;
end $$;

create or replace function public.tg_npd_project() returns trigger
language plpgsql security definer set search_path = public as $$
declare blockers text[]; u uuid; s smallint;
  controlled text[] := array['project_code','project_owner_id','direct_manager_id','official_start_date',
                             'final_product_name','product_code','barcode','launch_date','status','cc_user_ids','org_id'];
  k text;
begin
  if tg_op = 'INSERT' then
    if new.stage <> 1 then raise exception 'New NPD projects must start at Stage 1 (Idea Generation)' using errcode='42501'; end if;
    return new;
  end if;

  if new.org_id <> old.org_id then raise exception 'NPD project organization cannot change' using errcode='42501'; end if;

  -- Controlled fields: only owner/manager/project owner/lead
  if auth.uid() is not null and not public.can_govern_npd(old.id) then
    foreach k in array controlled loop
      if (to_jsonb(new)->k) is distinct from (to_jsonb(old)->k) then
        raise exception 'Field "%" is controlled; only the project owner or management can change it', k using errcode='42501';
      end if;
    end loop;
  end if;

  if new.stage is distinct from old.stage then
    if auth.uid() is not null and not public.can_govern_npd(old.id) then
      raise exception 'Only the project owner or management can move stages' using errcode='42501';
    end if;
    if old.status <> 'active' then
      raise exception 'Project is % — reactivate it before changing stage', old.status using errcode='42501';
    end if;
    if new.stage = old.stage + 1 then
      blockers := public.npd_gate_blockers(old.id);
      if array_length(blockers, 1) > 0 then
        raise exception 'Stage gate not met: %', array_to_string(blockers, '; ') using errcode='23514';
      end if;
    elsif new.stage < old.stage and old.stage >= 5 and new.stage >= 4 then
      if not public.is_org_admin(old.org_id) and auth.uid() is not null then
        raise exception 'Only management can send a project back for rework' using errcode='42501';
      end if;
    else
      raise exception 'Invalid stage transition % → % (stages are fixed and cannot be skipped)', old.stage, new.stage
        using errcode='42501';
    end if;
    -- Default rule: official start = first formal presentation to management & departments
    if new.stage = 4 and new.official_start_date is null then
      new.official_start_date := case (select npd_start_rule from public.organizations where id = new.org_id)
        when 'first_formal_presentation' then new.first_presentation_date
        when 'approval_date' then current_date
        else null end;
    end if;
    if new.stage = 9 then new.status := 'active'; end if;
    if new.stage = 10 then new.status := 'launched'; end if;
  end if;
  return new;
end $$;
create trigger npd_rules before insert or update on public.npd_projects
  for each row execute function public.tg_npd_project();

create or replace function public.tg_npd_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare s smallint; u uuid; v_actor uuid := coalesce(auth.uid(), new.owner_id);
begin
  if tg_op = 'INSERT' then
    for s in 1..10 loop
      insert into public.npd_stage_plan(owner_id, project_id, stage, actual_start)
      values (v_actor, new.id, s, case when s = 1 then clock_timestamp() end);
    end loop;
    insert into public.npd_stage_history(owner_id, project_id, from_stage, to_stage, note)
    values (v_actor, new.id, null, 1, 'Idea submitted');
    perform public.npd_enter_stage(new, 1::smallint);
    for u in select user_id from public.org_members where org_id = new.org_id and role in ('owner','manager')
              and status = 'active' and deleted_at is null loop
      if u <> v_actor then
        perform public.notify(u, new.org_id, 'npd_idea', 'New product idea: ' || new.name, new.description, 'npd_project', new.id);
      end if;
    end loop;
    return new;
  end if;
  if new.stage is distinct from old.stage then
    update public.npd_stage_plan set actual_end = clock_timestamp() where project_id = new.id and stage = old.stage;
    update public.npd_stage_plan set actual_start = clock_timestamp(), actual_end = null where project_id = new.id and stage = new.stage;
    insert into public.npd_stage_history(owner_id, project_id, from_stage, to_stage)
    values (v_actor, new.id, old.stage, new.stage);
    if new.stage > old.stage then perform public.npd_enter_stage(new, new.stage); end if;
    if public.automation_enabled(new.org_id, 'npd_stage_notify_next') then
      for u in select r from public.npd_recipients(new.id) r loop
        if u <> v_actor then
          perform public.notify(u, new.org_id, 'npd_stage_changed',
            new.name || ': moved to ' || (select name from public.npd_stages where stage = new.stage), null, 'npd_project', new.id);
        end if;
      end loop;
    end if;
  end if;
  return new;
end $$;
create trigger npd_after after insert or update on public.npd_projects
  for each row execute function public.tg_npd_after();

-- Convenience RPC used by the UI (runs with caller's rights → RLS + trigger checks apply)
create or replace function public.npd_advance_stage(p_project uuid) returns smallint
language plpgsql security invoker set search_path = public as $$
declare v smallint;
begin
  update public.npd_projects set stage = stage + 1 where id = p_project returning stage into v;
  if v is null then raise exception 'Project not found or not permitted' using errcode='42501'; end if;
  return v;
end $$;

-- Overdue approvals → escalate to org admins + direct manager (automation #5)
create or replace function public.run_approval_escalations() returns int
language plpgsql security definer set search_path = public as $$
declare r record; u uuid; n int := 0;
begin
  for r in select a.*, p.direct_manager_id from public.npd_approval_requests a
             join public.npd_projects p on p.id = a.project_id
            where a.status = 'pending' and a.deleted_at is null and a.due_at < now() and a.escalated_at is null
              and public.automation_enabled(a.org_id, 'approval_escalation') loop
    for u in select user_id from public.org_members where org_id = r.org_id and role in ('owner','manager')
              and status='active' and deleted_at is null
             union select r.direct_manager_id where r.direct_manager_id is not null loop
      perform public.notify(u, r.org_id, 'approval_overdue', 'Overdue approval: ' || r.title,
                            'Was due ' || to_char(r.due_at, 'YYYY-MM-DD'), 'npd_project', r.project_id);
    end loop;
    update public.npd_approval_requests set escalated_at = now() where id = r.id;
    perform public.log_automation(r.org_id, 'approval_escalation', 'npd_approval_request', r.id, 'success', '{}');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.run_approval_escalations() from public, anon, authenticated;

-- ------------------------ DEFAULT ORG CONFIGURATION --------------------
create or replace function public.seed_org_defaults(p_org uuid, p_owner uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d record;
begin
  insert into public.automations(owner_id, org_id, kind)
  select p_owner, p_org, k from unnest(array['npd_approved_create_tasks','npd_stage_notify_next','sample_notify_reviewers',
    'task_overdue_notify','approval_escalation','launch_checklist','forecast_refresh_planning','meeting_action_items']) k
  on conflict do nothing;

  insert into public.npd_stage_requirements(owner_id, org_id, stage, kind, code, label, department_id, sort_order)
  select p_owner, p_org, x.stage, x.kind, x.code, x.label,
         (select id from public.departments where org_id = p_org and code = x.dept), x.ord
  from (values
    (2,'approval','marketing_evaluation','Marketing evaluation','MKT',1),
    (2,'approval','management_decision','Initial management decision','MGT',2),
    (6,'approval','review_marketing','Marketing review','MKT',1),
    (6,'approval','review_rnd','R&D review','RND',2),
    (6,'approval','review_production','Production review','PRD',3),
    (6,'approval','review_quality','Quality review','QA',4),
    (6,'approval','review_finance','Finance review','FIN',5),
    (6,'approval','review_sales','Sales review','SAL',6),
    (7,'approval','final_specifications','Final product specifications','QA',1),
    (7,'approval','final_formulation','Final formulation','RND',2),
    (7,'approval','final_cost','Final product cost','FIN',3),
    (7,'approval','selling_price','Selling price','FIN',4),
    (7,'approval','target_margin','Target margin','FIN',5),
    (7,'approval','packaging','Packaging approval','MKT',6),
    (7,'approval','quality','Quality approval','QA',7),
    (7,'approval','production','Production approval','PRD',8),
    (7,'approval','management','Management approval','MGT',9),
    (8,'checklist','procurement_readiness','Procurement readiness','PRC',1),
    (8,'checklist','warehouse_readiness','Warehouse readiness','WH',2),
    (8,'checklist','marketing_materials','Marketing materials ready','MKT',3),
    (8,'checklist','sales_materials','Sales materials ready','SAL',4)
  ) as x(stage, kind, code, label, dept, ord)
  on conflict do nothing;

  insert into public.npd_task_templates(owner_id, org_id, stage, kind, title, department_id, offset_days)
  select p_owner, p_org, x.stage, x.kind, x.title, (select id from public.departments where org_id = p_org and code = x.dept), x.days
  from (values
    (3,'task','Prepare project brief and present to management','MGT',7),
    (3,'task','Confirm participating departments and responsibilities','MGT',7),
    (4,'task','Define positioning, target audience and naming','MKT',14),
    (4,'task','Develop first formulation and ingredient specs','RND',21),
    (4,'task','Assess production feasibility and equipment','PRD',21),
    (4,'task','Define quality standards and shelf-life tests','QA',21),
    (4,'task','Prepare preliminary cost and pricing','FIN',21),
    (5,'task','Produce sample v1 and record test results','RND',14),
    (8,'task','Assign product code and barcode','SAL',7),
    (8,'task','Approve sales forecast for procurement planning','SAL',10),
    (9,'checklist','Initial production quantity confirmed','PRD',3),
    (9,'checklist','Distribution ready','LOG',5),
    (9,'checklist','Sales team briefed','SAL',5),
    (9,'checklist','Marketing campaign live','MKT',7),
    (10,'task','Collect 30-day sales and customer feedback','SAL',30),
    (10,'task','Prepare post-launch performance report','MKT',45)
  ) as x(stage, kind, title, dept, days);
end $$;
revoke execute on function public.seed_org_defaults(uuid, uuid) from public, anon, authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_name text;
begin
  v_name := coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email,'@',1));
  insert into public.profiles(id, owner_id, email, full_name) values (new.id, new.id, new.email, v_name);
  insert into public.user_settings(owner_id) values (new.id);
  if coalesce((new.raw_user_meta_data->>'skip_org')::boolean, false) then return new; end if;
  insert into public.organizations(owner_id, name) values (new.id, v_name || '''s Company') returning id into v_org;
  insert into public.org_members(owner_id, org_id, user_id, role) values (new.id, v_org, new.id, 'owner');
  insert into public.departments(owner_id, org_id, name, code, color)
  select new.id, v_org, d.name, d.code, d.color from (values
    ('Marketing','MKT','#B79CED'),('Sales','SAL','#7FC8A9'),('Sales Operations','SOP','#8FD3C1'),
    ('Finance','FIN','#F6D365'),('Production','PRD','#F4A261'),('Quality','QA','#6B8AFD'),
    ('R&D','RND','#E58FB4'),('Procurement','PRC','#9CC5FF'),('Warehouse','WH','#C2B280'),
    ('Logistics','LOG','#A3C4BC'),('IT','IT','#9AA5B1'),('Management','MGT','#1F2A44')) d(name, code, color);
  perform public.seed_org_defaults(v_org, new.id);
  return new;
end $$;
