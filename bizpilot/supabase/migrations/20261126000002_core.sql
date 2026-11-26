-- BizPilot: core business tables (Milestone 2)
-- Conventions: numeric(18,4) money/qty, business_id on every row, composite
-- (id, business_id) foreign keys so a row can never reference another
-- tenant's data, append-only ledgers, no DELETE on posted documents.

create table public.suppliers (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses(id),
  name           text not null check (length(trim(name)) > 0),
  phone          text not null default '',
  lead_time_days int not null default 3 check (lead_time_days >= 0),
  terms_days     int not null default 30 check (terms_days >= 0),
  archived_at    timestamptz,
  created_at     timestamptz not null default now(),
  unique (id, business_id)
);

create table public.products (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses(id),
  name            text not null check (length(trim(name)) > 0),
  sku             text not null default '',
  category        text not null default '',
  price           numeric(18,4) not null default 0 check (price >= 0),
  avg_cost        numeric(18,4) not null default 0 check (avg_cost >= 0),
  case_size       int not null default 1 check (case_size >= 1),
  reorder_point   numeric(18,4) not null default 0 check (reorder_point >= 0),
  max_stock       numeric(18,4) check (max_stock >= 0),
  on_hand         numeric(18,4) not null default 0, -- maintained only by posting functions
  supplier_id     uuid,
  lead_time_days  int check (lead_time_days >= 0),
  moq             int not null default 0 check (moq >= 0),
  shelf_life_days int check (shelf_life_days > 0),
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  unique (id, business_id),
  foreign key (supplier_id, business_id) references public.suppliers(id, business_id)
);
create unique index products_sku_unique on public.products (business_id, sku) where sku <> '';

create table public.customers (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id),
  name        text not null check (length(trim(name)) > 0),
  phone       text not null default '',
  terms_days  int not null default 14 check (terms_days >= 0),
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (id, business_id)
);

create table public.cash_accounts (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id),
  name        text not null,
  kind        text not null check (kind in ('cash', 'bank', 'wallet')),
  created_at  timestamptz not null default now(),
  unique (id, business_id)
);

create table public.sales_invoices (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses(id),
  number           text,
  customer_id      uuid,
  invoice_date     date not null default current_date,
  due_date         date not null default current_date,
  status           text not null default 'draft' check (status in ('draft', 'confirmed', 'voided')),
  invoice_discount numeric(18,4) not null default 0 check (invoice_discount >= 0),
  gross            numeric(18,4) not null default 0,
  discount         numeric(18,4) not null default 0,
  net              numeric(18,4) not null default 0,
  tax              numeric(18,4) not null default 0,
  total            numeric(18,4) not null default 0,
  cost             numeric(18,4) not null default 0,
  paid             numeric(18,4) not null default 0,
  returned_value   numeric(18,4) not null default 0,
  note             text not null default '',
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now(),
  confirmed_at     timestamptz,
  unique (id, business_id),
  unique (business_id, number),
  foreign key (customer_id, business_id) references public.customers(id, business_id)
);
create index on public.sales_invoices (business_id, invoice_date);

create table public.sales_invoice_lines (
  id                     uuid primary key default gen_random_uuid(),
  business_id            uuid not null,
  invoice_id             uuid not null,
  line_no                int not null,
  product_id             uuid not null,
  qty                    numeric(18,4) not null check (qty > 0),
  unit_price             numeric(18,4) not null check (unit_price >= 0),
  discount               numeric(6,4) not null default 0 check (discount >= 0 and discount < 1),
  -- frozen at confirmation:
  unit_cost              numeric(18,4) not null default 0,
  gross                  numeric(18,4) not null default 0,
  line_discount          numeric(18,4) not null default 0,
  invoice_discount_alloc numeric(18,4) not null default 0,
  gross_ex_tax           numeric(18,4) not null default 0,
  net                    numeric(18,4) not null default 0,
  tax                    numeric(18,4) not null default 0,
  total                  numeric(18,4) not null default 0,
  cost                   numeric(18,4) not null default 0,
  returned_qty           numeric(18,4) not null default 0,
  unique (invoice_id, line_no),
  foreign key (invoice_id, business_id) references public.sales_invoices(id, business_id) on delete cascade,
  foreign key (product_id, business_id) references public.products(id, business_id)
);

create table public.stock_movements (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null,
  product_id    uuid not null,
  movement_date date not null,
  type          text not null check (type in
                  ('opening', 'purchase_receipt', 'sale', 'sale_return', 'adjustment', 'void_reversal')),
  qty           numeric(18,4) not null check (qty <> 0),
  unit_cost     numeric(18,4) not null default 0,
  ref_id        uuid,
  reason        text not null default '',
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  foreign key (product_id, business_id) references public.products(id, business_id)
);
create index on public.stock_movements (business_id, product_id, movement_date);

create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null,
  direction       text not null check (direction in ('in', 'out')),
  party_id        uuid,
  account_id      uuid not null,
  method          text not null check (method in ('cash', 'bank', 'wallet', 'card', 'other')),
  amount          numeric(18,4) not null check (amount > 0),
  payment_date    date not null default current_date,
  idempotency_key text,
  created_by      uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  unique (id, business_id),
  unique (business_id, idempotency_key),
  foreign key (account_id, business_id) references public.cash_accounts(id, business_id)
);

create table public.payment_allocations (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  payment_id  uuid not null,
  document_id uuid not null,
  amount      numeric(18,4) not null check (amount > 0),
  foreign key (payment_id, business_id) references public.payments(id, business_id)
);

create table public.account_transactions (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  account_id  uuid not null,
  txn_date    date not null,
  amount      numeric(18,4) not null check (amount <> 0),
  kind        text not null check (kind in
                ('opening', 'customer_payment', 'supplier_payment', 'expense', 'refund', 'transfer')),
  ref_id      uuid,
  memo        text not null default '',
  created_at  timestamptz not null default now(),
  foreign key (account_id, business_id) references public.cash_accounts(id, business_id)
);
create index on public.account_transactions (business_id, account_id, txn_date);

create table public.expenses (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses(id),
  expense_date date not null default current_date,
  category     text not null,
  account_id   uuid not null,
  amount       numeric(18,4) not null check (amount > 0),
  note         text not null default '',
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now(),
  foreign key (account_id, business_id) references public.cash_accounts(id, business_id)
);

create table public.purchase_orders (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses(id),
  number        text not null,
  supplier_id   uuid not null,
  order_date    date not null default current_date,
  status        text not null default 'draft' check (status in ('draft', 'approved', 'received', 'cancelled')),
  from_advisor  boolean not null default false,
  received_date date,
  paid          numeric(18,4) not null default 0,
  created_by    uuid default auth.uid(),
  approved_by   uuid,
  created_at    timestamptz not null default now(),
  unique (id, business_id),
  unique (business_id, number),
  foreign key (supplier_id, business_id) references public.suppliers(id, business_id)
);

create table public.purchase_order_lines (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null,
  po_id        uuid not null,
  product_id   uuid not null,
  qty          numeric(18,4) not null check (qty > 0),
  unit_cost    numeric(18,4) not null check (unit_cost >= 0),
  received_qty numeric(18,4) not null default 0,
  foreign key (po_id, business_id) references public.purchase_orders(id, business_id) on delete cascade,
  foreign key (product_id, business_id) references public.products(id, business_id)
);

-- Ledgers are append-only for everyone (including service role).
create trigger stock_movements_append_only before update or delete on public.stock_movements
  for each row execute function public.forbid_change();
create trigger account_transactions_append_only before update or delete on public.account_transactions
  for each row execute function public.forbid_change();
create trigger payments_append_only before update or delete on public.payments
  for each row execute function public.forbid_change();
create trigger payment_allocations_append_only before update or delete on public.payment_allocations
  for each row execute function public.forbid_change();

-- Posted invoices: no delete, ever.
create or replace function public.forbid_posted_delete()
returns trigger language plpgsql as $$
begin
  if old.status <> 'draft' then
    raise exception 'posted documents cannot be deleted; void or return instead' using errcode = '42501';
  end if;
  return old;
end;
$$;
create trigger sales_invoices_no_posted_delete before delete on public.sales_invoices
  for each row execute function public.forbid_posted_delete();

-- Audit
create trigger products_audit after insert or update on public.products
  for each row execute function public.audit_row();
create trigger sales_invoices_audit after insert or update or delete on public.sales_invoices
  for each row execute function public.audit_row();
create trigger purchase_orders_audit after insert or update on public.purchase_orders
  for each row execute function public.audit_row();
create trigger expenses_audit after insert on public.expenses
  for each row execute function public.audit_row();

-- ------------------------------------------------------------------ RLS
-- Read: any active member. Write: explicit permission. Ledger tables have
-- no write policies at all: only posting functions write them.
do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('suppliers', 'suppliers.write'),
      ('products', 'catalog.write'),
      ('customers', 'customers.write'),
      ('cash_accounts', 'finance.write'),
      ('expenses', null),
      ('stock_movements', null),
      ('payments', null),
      ('payment_allocations', null),
      ('account_transactions', null),
      ('sales_invoices', null),
      ('sales_invoice_lines', null),
      ('purchase_orders', null),
      ('purchase_order_lines', null)
    ) as v(tbl, perm)
  loop
    execute format('alter table public.%I enable row level security', t.tbl);
    execute format(
      'create policy %I on public.%I for select to authenticated using (business_id in (select public.my_business_ids()))',
      t.tbl || '_select', t.tbl);
    if t.perm is not null then
      execute format(
        'create policy %I on public.%I for insert to authenticated with check (public.has_permission(business_id, %L))',
        t.tbl || '_insert', t.tbl, t.perm);
      execute format(
        'create policy %I on public.%I for update to authenticated using (public.has_permission(business_id, %L)) with check (public.has_permission(business_id, %L))',
        t.tbl || '_update', t.tbl, t.perm, t.perm);
    end if;
  end loop;
end;
$$;

-- Products: on_hand and avg_cost are ledger-derived; block direct edits.
create or replace function public.protect_product_ledger_fields()
returns trigger language plpgsql as $$
begin
  if current_setting('bizpilot.posting', true) is distinct from 'on' then
    if tg_op = 'INSERT' and new.on_hand <> 0 then
      raise exception 'opening stock must be posted as a stock movement' using errcode = '42501';
    elsif tg_op = 'UPDATE' and (new.on_hand is distinct from old.on_hand or new.avg_cost is distinct from old.avg_cost) then
      raise exception 'on_hand and avg_cost change only through posting functions' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger products_protect_ledger before insert or update on public.products
  for each row execute function public.protect_product_ledger_fields();

-- Draft sales documents are editable by sellers; posted ones are not.
create policy sales_invoices_insert on public.sales_invoices for insert to authenticated
  with check (public.has_permission(business_id, 'sales.post') and status = 'draft' and paid = 0 and number is null);
create policy sales_invoices_update on public.sales_invoices for update to authenticated
  using (public.has_permission(business_id, 'sales.post') and status = 'draft')
  with check (status = 'draft' and paid = 0 and number is null);
create policy sales_invoices_delete on public.sales_invoices for delete to authenticated
  using (public.has_permission(business_id, 'sales.post') and status = 'draft');

create policy sales_lines_write on public.sales_invoice_lines for all to authenticated
  using (public.has_permission(business_id, 'sales.post')
         and exists (select 1 from public.sales_invoices i where i.id = invoice_id and i.status = 'draft'))
  with check (public.has_permission(business_id, 'sales.post')
         and exists (select 1 from public.sales_invoices i where i.id = invoice_id and i.status = 'draft'));

create policy purchase_orders_insert on public.purchase_orders for insert to authenticated
  with check (public.has_permission(business_id, 'purchasing.write') and status = 'draft');
create policy purchase_orders_update on public.purchase_orders for update to authenticated
  using (public.has_permission(business_id, 'purchasing.write') and status = 'draft')
  with check (status = 'draft');
create policy po_lines_write on public.purchase_order_lines for all to authenticated
  using (public.has_permission(business_id, 'purchasing.write')
         and exists (select 1 from public.purchase_orders p where p.id = po_id and p.status = 'draft'))
  with check (public.has_permission(business_id, 'purchasing.write')
         and exists (select 1 from public.purchase_orders p where p.id = po_id and p.status = 'draft'));
