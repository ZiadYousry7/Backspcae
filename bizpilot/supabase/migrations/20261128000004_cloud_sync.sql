-- BizPilot: cloud sync (ADR-014), team invitations, account deletion.
--
-- Sync model: every change made in the app is an "op" (sale, payment, stock
-- count...). Devices send ops to push_ops(); the server checks the sender's
-- permission for each op kind and appends it to ONE ordered log per business.
-- Every device replays the log in that order with the same code, so all
-- devices hold identical books. The log is append-only.

-- ------------------------------------------------------------ members
alter table public.business_members add column if not exists email text;

-- The inventory role does counts and maintains products (as the app describes).
insert into public.role_permissions (role, permission) values
  ('inventory', 'catalog.write'), ('inventory', 'inventory.adjust')
on conflict do nothing;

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
  insert into public.business_members (business_id, user_id, role, email)
  values (v_id, auth.uid(), 'owner', lower(auth.email()));
  return v_id;
end;
$$;

-- Businesses I belong to, with my role.
create or replace function public.my_businesses()
returns table (id uuid, name text, currency text, role public.app_role, created_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select b.id, b.name, b.currency::text, m.role, b.created_at
  from public.business_members m
  join public.businesses b on b.id = m.business_id
  where m.user_id = auth.uid() and m.status = 'active'
  order by b.created_at
$$;

-- ------------------------------------------------------------ invitations
create table public.business_invitations (
  business_id uuid not null references public.businesses(id) on delete cascade,
  email       text not null check (email = lower(trim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        public.app_role not null check (role <> 'owner'),
  invited_by  uuid not null,
  created_at  timestamptz not null default now(),
  primary key (business_id, email)
);
alter table public.business_invitations enable row level security;
create policy invitations_select on public.business_invitations for select to authenticated
  using (public.has_permission(business_id, 'team.manage'));
-- Writes only through the functions below.

create or replace function public.invite_member(p_business uuid, p_email text, p_role public.app_role)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
begin
  if not public.has_permission(p_business, 'team.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_role = 'owner' then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  if exists (select 1 from public.business_members where business_id = p_business and email = v_email) then
    raise exception 'already_member' using errcode = '23505';
  end if;
  insert into public.business_invitations (business_id, email, role, invited_by)
  values (p_business, v_email, p_role, auth.uid())
  on conflict (business_id, email) do update set role = excluded.role;
end;
$$;

-- Called after sign-in: joins every business that invited my (verified) email.
create or replace function public.accept_invitations()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_email text := lower(auth.email());
  v_count integer := 0;
  r record;
begin
  if auth.uid() is null or v_email is null then
    return 0;
  end if;
  for r in select * from public.business_invitations where email = v_email loop
    insert into public.business_members (business_id, user_id, role, email)
    values (r.business_id, auth.uid(), r.role, v_email)
    on conflict (business_id, user_id) do nothing;
    delete from public.business_invitations where business_id = r.business_id and email = v_email;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- Members and pending invitations, for the Team screen.
create or replace function public.business_team(p_business uuid)
returns table (email text, role public.app_role, status text, is_me boolean)
language sql stable security definer set search_path = public
as $$
  select m.email, m.role, m.status, m.user_id = auth.uid()
  from public.business_members m
  where m.business_id = p_business
    and p_business in (select public.my_business_ids())
  union all
  select i.email, i.role, 'invited', false
  from public.business_invitations i
  where i.business_id = p_business
    and public.has_permission(p_business, 'team.manage')
$$;

create or replace function public.remove_member(p_business uuid, p_email text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
begin
  if not public.has_permission(p_business, 'team.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if exists (select 1 from public.business_members
             where business_id = p_business and email = v_email and role = 'owner') then
    raise exception 'cannot_remove_owner' using errcode = '42501';
  end if;
  delete from public.business_invitations where business_id = p_business and email = v_email;
  delete from public.business_members where business_id = p_business and email = v_email;
end;
$$;

-- ------------------------------------------------------------ op log
create table public.ledger_heads (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  last_seq    bigint not null default 0
);

create table public.ledger_ops (
  business_id uuid not null references public.businesses(id) on delete cascade,
  seq         bigint not null,
  op_id       uuid not null unique,
  kind        text not null,
  v           smallint not null default 1,
  payload     jsonb not null,
  author      uuid not null,
  created_at  timestamptz not null default now(),
  primary key (business_id, seq)
);

alter table public.ledger_heads enable row level security;
alter table public.ledger_ops enable row level security;
create policy ledger_ops_select on public.ledger_ops for select to authenticated
  using (business_id in (select public.my_business_ids()));
-- No insert/update/delete policies: ops are written only by push_ops().

-- Append-only, except during an owner-requested account deletion (purge).
create or replace function public.forbid_change()
returns trigger
language plpgsql
as $$
begin
  -- Only inside delete_my_account() (runs as the function owner); a client
  -- session setting the flag itself still meets RLS, which allows no deletes.
  if tg_op = 'DELETE' and current_setting('bizpilot.purge', true) = 'on'
     and current_user not in ('authenticated', 'anon') then
    return old;
  end if;
  raise exception 'append_only: % rows cannot be %d', tg_table_name, lower(tg_op)
    using errcode = '42501';
end;
$$;

create trigger ledger_ops_append_only before update or delete on public.ledger_ops
  for each row execute function public.forbid_change();

-- Permission each op kind needs. Same table as the app (lib/data/ops.dart);
-- a test checks they match. Unknown kinds are refused.
create or replace function public.op_permission(p_kind text)
returns text
language sql immutable
as $$
  select case p_kind
    when 'ledger.snapshot' then 'business.snapshot'   -- owner only (via '*')
    when 'business.update' then 'business.manage'
    when 'product.add' then 'catalog.write'
    when 'product.update' then 'catalog.write'
    when 'customer.add' then 'customers.write'
    when 'customer.update' then 'customers.write'
    when 'supplier.add' then 'suppliers.write'
    when 'supplier.update' then 'suppliers.write'
    when 'sale.save' then 'sales.post'
    when 'sale.confirm' then 'sales.post'
    when 'sale.discard' then 'sales.post'
    when 'sale.void' then 'sales.void'
    when 'sale.return' then 'sales.void'
    when 'payment.receive' then 'payments.receive'
    when 'stock.adjust' then 'inventory.adjust'
    when 'stock.count' then 'inventory.adjust'
    when 'po.create' then 'purchasing.write'
    when 'po.approve' then 'purchasing.approve'
    when 'po.cancel' then 'purchasing.approve'
    when 'po.receive' then 'purchasing.receive'
    when 'po.pay' then 'payments.pay'
    when 'expense.record' then 'finance.write'
    else null
  end
$$;

-- Appends ops in order. Idempotent (an op id already stored is skipped), so
-- a device can safely resend after a lost reply. Ops the sender's role may
-- not perform are returned as rejected; the others are still stored.
create or replace function public.push_ops(p_business uuid, p_ops jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_op jsonb;
  v_id text;
  v_kind text;
  v_perm text;
  v_seq bigint;
  v_accepted integer := 0;
  v_rejected jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_business not in (select public.my_business_ids()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 200 then
    raise exception 'invalid_batch' using errcode = '22023';
  end if;

  insert into public.ledger_heads (business_id) values (p_business) on conflict do nothing;
  perform 1 from public.ledger_heads where business_id = p_business for update; -- one writer at a time

  for v_op in select value from jsonb_array_elements(p_ops) loop
    v_id := v_op->>'id';
    v_kind := v_op->>'kind';
    if v_id is null or v_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'invalid_id');
      continue;
    end if;
    if exists (select 1 from public.ledger_ops where op_id = v_id::uuid) then
      continue;
    end if;
    v_perm := public.op_permission(v_kind);
    if v_perm is null then
      v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'unknown_kind');
      continue;
    end if;
    if not public.has_permission(p_business, v_perm) then
      v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'forbidden');
      continue;
    end if;
    if jsonb_typeof(v_op->'args') <> 'object' or octet_length(v_op::text) > 5000000 then
      v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'invalid_op');
      continue;
    end if;
    update public.ledger_heads set last_seq = last_seq + 1
    where business_id = p_business returning last_seq into v_seq;
    insert into public.ledger_ops (business_id, seq, op_id, kind, v, payload, author)
    values (p_business, v_seq, v_id::uuid, v_kind, coalesce((v_op->>'v')::smallint, 1), v_op, auth.uid());
    v_accepted := v_accepted + 1;
  end loop;
  return jsonb_build_object('accepted', v_accepted, 'rejected', v_rejected);
end;
$$;

-- ------------------------------------------------------------ account deletion
-- Required by Google Play and the App Store for apps with sign-in. Deletes
-- every business I own with all its data, my other memberships, and my
-- sign-in account. Irreversible.
create or replace function public.delete_my_account()
returns void
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  b uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform set_config('bizpilot.purge', 'on', true);
  for b in select business_id from public.business_members where user_id = v_uid and role = 'owner' loop
    delete from public.ledger_ops where business_id = b;
    delete from public.payment_allocations where business_id = b;
    delete from public.payments where business_id = b;
    delete from public.account_transactions where business_id = b;
    delete from public.expenses where business_id = b;
    delete from public.stock_movements where business_id = b;
    delete from public.sales_invoice_lines where business_id = b;
    delete from public.sales_invoices where business_id = b;
    delete from public.purchase_order_lines where business_id = b;
    delete from public.purchase_orders where business_id = b;
    delete from public.products where business_id = b;
    delete from public.customers where business_id = b;
    delete from public.suppliers where business_id = b;
    delete from public.cash_accounts where business_id = b;
    delete from public.businesses where id = b;
    delete from public.audit_log where business_id = b;
  end loop;
  delete from public.business_members where user_id = v_uid;
  delete from auth.users where id = v_uid;
  perform set_config('bizpilot.purge', 'off', true);
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
revoke all on function public.push_ops(uuid, jsonb) from public, anon;
revoke all on function public.invite_member(uuid, text, public.app_role) from public, anon;
revoke all on function public.remove_member(uuid, text) from public, anon;
revoke all on function public.accept_invitations() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.push_ops(uuid, jsonb) to authenticated;
grant execute on function public.invite_member(uuid, text, public.app_role) to authenticated;
grant execute on function public.remove_member(uuid, text) to authenticated;
grant execute on function public.accept_invitations() to authenticated;
