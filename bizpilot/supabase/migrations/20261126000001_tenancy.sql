-- BizPilot: tenancy, roles, permissions, audit (Milestone 1)
-- Every tenant-owned row carries business_id and is protected by RLS.

create extension if not exists pgcrypto;

create type public.app_role as enum (
  'owner', 'admin', 'manager', 'sales', 'inventory', 'finance', 'merchandiser'
);

create table public.businesses (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null check (length(trim(name)) > 0),
  business_type        text not null default 'distribution'
                       check (business_type in ('distribution', 'retail', 'brand', 'services')),
  country              char(2) not null default 'EG',
  currency             char(3) not null default 'EGP',
  timezone             text not null default 'Africa/Cairo',
  tax_mode             text not null default 'none' check (tax_mode in ('none', 'exclusive', 'inclusive')),
  tax_rate             numeric(6,4) not null default 0.14 check (tax_rate >= 0 and tax_rate < 1),
  min_margin           numeric(6,4) not null default 0.15 check (min_margin >= 0 and min_margin < 1),
  allow_negative_stock boolean not null default false,
  monthly_sales_target numeric(18,4) not null default 0 check (monthly_sales_target >= 0),
  week_start           smallint not null default 6 check (week_start between 1 and 7), -- 6 = Saturday
  created_by           uuid not null,
  created_at           timestamptz not null default now()
);

create table public.business_members (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id     uuid not null,
  role        public.app_role not null,
  status      text not null default 'active' check (status in ('active', 'invited', 'disabled')),
  created_at  timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index on public.business_members (user_id);

-- Default permission matrix (docs/02-MVP-SCOPE.md §5). '*' = everything.
create table public.role_permissions (
  role       public.app_role not null,
  permission text not null,
  primary key (role, permission)
);

insert into public.role_permissions (role, permission) values
  ('owner', '*'),
  ('admin', 'business.manage'), ('admin', 'team.manage'), ('admin', 'catalog.write'),
  ('admin', 'sales.post'), ('admin', 'sales.void'), ('admin', 'payments.receive'), ('admin', 'payments.pay'),
  ('admin', 'inventory.adjust'), ('admin', 'purchasing.write'), ('admin', 'purchasing.approve'),
  ('admin', 'purchasing.receive'), ('admin', 'finance.write'), ('admin', 'customers.write'),
  ('admin', 'suppliers.write'), ('admin', 'audit.read'), ('admin', 'costs.read'),
  ('manager', 'catalog.write'), ('manager', 'sales.post'), ('manager', 'sales.void'),
  ('manager', 'payments.receive'), ('manager', 'inventory.adjust'), ('manager', 'purchasing.write'),
  ('manager', 'purchasing.approve'), ('manager', 'purchasing.receive'), ('manager', 'customers.write'),
  ('manager', 'suppliers.write'), ('manager', 'costs.read'),
  ('sales', 'sales.post'), ('sales', 'payments.receive'), ('sales', 'customers.write'),
  ('inventory', 'purchasing.write'), ('inventory', 'purchasing.receive'), ('inventory', 'costs.read'),
  ('finance', 'payments.receive'), ('finance', 'payments.pay'), ('finance', 'finance.write'),
  ('finance', 'costs.read'),
  ('merchandiser', 'visits.write');

-- Helpers: SECURITY DEFINER so policies can call them without recursion;
-- search_path pinned against hijacking.
create or replace function public.my_business_ids()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select business_id from public.business_members
  where user_id = auth.uid() and status = 'active'
$$;

create or replace function public.has_permission(p_business uuid, p_permission text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.business_members m
    join public.role_permissions rp on rp.role = m.role
    where m.business_id = p_business
      and m.user_id = auth.uid()
      and m.status = 'active'
      and (rp.permission = p_permission or rp.permission = '*')
  )
$$;

-- Business creation goes through an RPC so the creator atomically becomes owner.
create or replace function public.create_business(
  p_name text,
  p_type text default 'distribution',
  p_currency text default 'EGP'
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  insert into public.businesses (name, business_type, currency, created_by)
  values (p_name, p_type, upper(p_currency), auth.uid())
  returning id into v_id;
  insert into public.business_members (business_id, user_id, role) values (v_id, auth.uid(), 'owner');
  return v_id;
end;
$$;

-- Gapless per-business document numbers. The row lock is held until commit,
-- and a rolled-back posting rolls back its number too.
create table public.document_sequences (
  business_id uuid not null references public.businesses(id) on delete cascade,
  doc_type    text not null,
  next_value  bigint not null,
  primary key (business_id, doc_type)
);

create or replace function public.next_document_number(p_business uuid, p_doc_type text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v bigint;
begin
  insert into public.document_sequences (business_id, doc_type, next_value)
  values (p_business, p_doc_type, 1)
  on conflict (business_id, doc_type)
  do update set next_value = public.document_sequences.next_value + 1
  returning next_value into v;
  return p_doc_type || '-' || lpad(v::text, 5, '0');
end;
$$;
revoke all on function public.next_document_number(uuid, text) from public;

-- Audit trail (who, when, before/after). Append-only.
create table public.audit_log (
  id          bigint generated always as identity primary key,
  business_id uuid not null,
  table_name  text not null,
  row_id      uuid,
  action      text not null,
  actor       uuid,
  at          timestamptz not null default now(),
  old_data    jsonb,
  new_data    jsonb
);
create index on public.audit_log (business_id, at desc);

create or replace function public.audit_row()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  o jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  n jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  insert into public.audit_log (business_id, table_name, row_id, action, actor, old_data, new_data)
  values (
    coalesce(n->>'business_id', o->>'business_id', n->>'id', o->>'id')::uuid,
    tg_table_name,
    coalesce(n->>'id', o->>'id')::uuid,
    lower(tg_op),
    auth.uid(),
    o,
    n
  );
  return coalesce(new, old);
end;
$$;

create or replace function public.forbid_change()
returns trigger
language plpgsql
as $$
begin
  raise exception 'append_only: % rows cannot be %d', tg_table_name, lower(tg_op)
    using errcode = '42501';
end;
$$;

create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function public.forbid_change();

-- RLS
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.role_permissions enable row level security;
alter table public.document_sequences enable row level security;
alter table public.audit_log enable row level security;

create policy businesses_select on public.businesses for select to authenticated
  using (id in (select public.my_business_ids()));
create policy businesses_update on public.businesses for update to authenticated
  using (public.has_permission(id, 'business.manage'))
  with check (public.has_permission(id, 'business.manage'));

create policy members_select on public.business_members for select to authenticated
  using (business_id in (select public.my_business_ids()));
create policy members_write on public.business_members for all to authenticated
  using (public.has_permission(business_id, 'team.manage'))
  with check (public.has_permission(business_id, 'team.manage') and role <> 'owner');

create policy role_permissions_read on public.role_permissions for select to authenticated using (true);

create policy audit_select on public.audit_log for select to authenticated
  using (public.has_permission(business_id, 'audit.read'));
-- No insert/update/delete policies on audit_log or document_sequences:
-- only SECURITY DEFINER functions write them.

create trigger businesses_audit after update on public.businesses
  for each row execute function public.audit_row();
create trigger members_audit after insert or update or delete on public.business_members
  for each row execute function public.audit_row();
