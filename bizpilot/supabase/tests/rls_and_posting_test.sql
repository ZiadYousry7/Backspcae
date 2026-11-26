-- BizPilot database tests: tenant isolation (RLS), permissions, posting
-- correctness, append-only ledgers. Any failed ASSERT aborts the run.
\set ON_ERROR_STOP 1
\echo '== BizPilot: RLS & posting tests =='

create or replace function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_user, false)
$$;
create or replace function pg_temp.id(k text) returns uuid language sql as $$
  select current_setting('test.' || k)::uuid
$$;
select set_config('test.userA', '11111111-1111-1111-1111-111111111111', false);
select set_config('test.userB', '22222222-2222-2222-2222-222222222222', false);
select set_config('test.userS', '33333333-3333-3333-3333-333333333333', false);

-- ------------------------------------------------------------ tenant A
set role authenticated;
select pg_temp.login(current_setting('test.userA'));
select set_config('test.bizA', public.create_business('Alpha Trading')::text, false);

with x as (insert into suppliers (business_id, name, lead_time_days) values (pg_temp.id('bizA'), 'Nile Dairy', 2) returning id)
select set_config('test.supA', id::text, false) from x;
with x as (insert into products (business_id, name, sku, price, avg_cost, case_size, supplier_id)
           values (pg_temp.id('bizA'), 'Milk', 'M1', 10, 6, 12, pg_temp.id('supA')) returning id)
select set_config('test.prodA', id::text, false) from x;
with x as (insert into products (business_id, name, sku, price, avg_cost) values (pg_temp.id('bizA'), 'Juice', 'J1', 15, 9) returning id)
select set_config('test.prodA2', id::text, false) from x;
with x as (insert into customers (business_id, name) values (pg_temp.id('bizA'), 'Al Nour Market') returning id)
select set_config('test.custA', id::text, false) from x;
with x as (insert into cash_accounts (business_id, name, kind) values (pg_temp.id('bizA'), 'Cash box', 'cash') returning id)
select set_config('test.cashA', id::text, false) from x;

select public.adjust_stock(pg_temp.id('prodA'), 100, 'opening balance');
select public.adjust_stock(pg_temp.id('prodA2'), 10, 'opening balance');

\echo '-- direct stock edits are blocked'
do $$ begin
  begin
    update products set on_hand = 999 where id = pg_temp.id('prodA');
    assert false, 'on_hand must not be directly editable';
  exception when insufficient_privilege then null; end;
end $$;

\echo '-- sales posting: draft has no effect; confirm freezes totals and moves stock once'
with x as (insert into sales_invoices (business_id, customer_id, invoice_discount) values (pg_temp.id('bizA'), pg_temp.id('custA'), 5) returning id)
select set_config('test.invA', id::text, false) from x;
insert into sales_invoice_lines (business_id, invoice_id, line_no, product_id, qty, unit_price, discount) values
  (pg_temp.id('bizA'), pg_temp.id('invA'), 1, pg_temp.id('prodA'), 3, 10, 0.10),
  (pg_temp.id('bizA'), pg_temp.id('invA'), 2, pg_temp.id('prodA2'), 1, 15, 0);
do $$ begin
  assert (select on_hand from products where id = pg_temp.id('prodA')) = 100, 'draft must not move stock';
end $$;
select number, gross, discount, net, total, cost from public.confirm_sales_invoice(pg_temp.id('invA'));
do $$
declare i sales_invoices;
begin
  select * into i from sales_invoices where id = pg_temp.id('invA');
  -- Same vector as bizpilot_calc test "no tax, line + invoice discount": gross 45, net 37, cost 27.
  assert i.number = 'INV-00001', 'gapless number assigned at confirmation';
  assert i.gross = 45 and i.net = 37 and i.discount = 8 and i.total = 37 and i.cost = 27,
    format('invoice totals wrong: %s', row_to_json(i));
  assert (select sum(invoice_discount_alloc) from sales_invoice_lines where invoice_id = i.id) = 5, 'allocation sums exactly';
  assert (select on_hand from products where id = pg_temp.id('prodA')) = 97, 'stock reduced once';
  assert (select count(*) from stock_movements where ref_id = i.id) = 2, 'two sale movements';
  begin
    perform public.confirm_sales_invoice(i.id);
    assert false, 'double confirmation must fail';
  exception when raise_exception then null; end;
end $$;

\echo '-- posted invoices are immutable'
do $$
declare n int;
begin
  update sales_invoices set total = 0 where id = pg_temp.id('invA');
  get diagnostics n = row_count;
  assert n = 0, 'posted invoice must not be updatable';
  delete from sales_invoices where id = pg_temp.id('invA');
  get diagnostics n = row_count;
  assert n = 0, 'posted invoice must not be deletable';
end $$;

\echo '-- payments settle receivables and never create revenue'
select public.record_customer_payment(pg_temp.id('bizA'), pg_temp.id('cashA'), 20, 'cash', pg_temp.id('invA'), null, current_date, 'key-1');
select public.record_customer_payment(pg_temp.id('bizA'), pg_temp.id('cashA'), 20, 'cash', pg_temp.id('invA'), null, current_date, 'key-1'); -- retried: idempotent
select public.record_customer_payment(pg_temp.id('bizA'), pg_temp.id('cashA'), 17, 'wallet', null, pg_temp.id('custA'));
do $$ begin
  assert (select paid from sales_invoices where id = pg_temp.id('invA')) = 37, 'fully paid';
  assert (select count(*) from payments where business_id = pg_temp.id('bizA')) = 2, 'idempotency key prevents duplicates';
  assert (select sum(net) from sales_invoices where business_id = pg_temp.id('bizA') and status = 'confirmed') = 37,
    'revenue unchanged by payments';
  assert (select sum(amount) from account_transactions where account_id = pg_temp.id('cashA')) = 37, 'cash moved once';
  begin
    perform public.record_customer_payment(pg_temp.id('bizA'), pg_temp.id('cashA'), 1, 'cash', pg_temp.id('invA'));
    assert false, 'paying a settled invoice must fail';
  exception when raise_exception then null; end;
end $$;

\echo '-- purchasing: approval required; receipt updates stock and weighted-average cost'
select set_config('test.poA', public.create_purchase_order(pg_temp.id('bizA'), pg_temp.id('supA'),
  jsonb_build_array(jsonb_build_object('product_id', pg_temp.id('prodA'), 'qty', 100, 'unit_cost', 8)))::text, false);
do $$ begin
  begin
    perform public.receive_purchase_order(pg_temp.id('poA'));
    assert false, 'receiving an unapproved PO must fail';
  exception when raise_exception then null; end;
end $$;
select public.approve_purchase_order(pg_temp.id('poA'));
select public.receive_purchase_order(pg_temp.id('poA'));
do $$
declare p products;
begin
  select * into p from products where id = pg_temp.id('prodA');
  assert p.on_hand = 197, format('on_hand %s', p.on_hand);
  assert p.avg_cost = round((97 * 6 + 100 * 8) / 197.0, 4), format('avg_cost %s', p.avg_cost);
  assert not exists (select 1 from public.stock_reconciliation(pg_temp.id('bizA'))), 'ledger reconciles';
end $$;

-- Add a salesperson to A (owner can manage team).
insert into business_members (business_id, user_id, role) values (pg_temp.id('bizA'), pg_temp.id('userS'), 'sales');
with x as (insert into sales_invoices (business_id) values (pg_temp.id('bizA')) returning id)
select set_config('test.invA2', id::text, false) from x;
insert into sales_invoice_lines (business_id, invoice_id, line_no, product_id, qty, unit_price)
values (pg_temp.id('bizA'), pg_temp.id('invA2'), 1, pg_temp.id('prodA'), 1, 10);

-- ------------------------------------------------------------ tenant B
select pg_temp.login(current_setting('test.userB'));
select set_config('test.bizB', public.create_business('Beta Foods')::text, false);
with x as (insert into products (business_id, name, price) values (pg_temp.id('bizB'), 'B product', 5) returning id)
select set_config('test.prodB', id::text, false) from x;
with x as (insert into sales_invoices (business_id) values (pg_temp.id('bizB')) returning id)
select set_config('test.invB', id::text, false) from x;

\echo '-- cross-tenant reads return nothing'
do $$ begin
  assert (select count(*) from businesses) = 1, 'B sees only its business';
  assert (select count(*) from products where business_id = pg_temp.id('bizA')) = 0, 'no A products';
  assert (select count(*) from sales_invoices where business_id = pg_temp.id('bizA')) = 0, 'no A invoices';
  assert (select count(*) from sales_invoice_lines where business_id = pg_temp.id('bizA')) = 0, 'no A lines';
  assert (select count(*) from stock_movements where business_id = pg_temp.id('bizA')) = 0, 'no A movements';
  assert (select count(*) from payments where business_id = pg_temp.id('bizA')) = 0, 'no A payments';
  assert (select count(*) from account_transactions where business_id = pg_temp.id('bizA')) = 0, 'no A cash';
  assert (select count(*) from customers where business_id = pg_temp.id('bizA')) = 0, 'no A customers';
  assert (select count(*) from business_members where business_id = pg_temp.id('bizA')) = 0, 'no A members';
  assert (select count(*) from audit_log where business_id = pg_temp.id('bizA')) = 0, 'no A audit';
  assert not exists (select 1 from public.stock_reconciliation(pg_temp.id('bizA'))), 'no A reconciliation data';
end $$;

\echo '-- cross-tenant writes are rejected'
do $$
declare n int;
begin
  begin
    insert into products (business_id, name) values (pg_temp.id('bizA'), 'injected');
    assert false, 'insert into another tenant must fail';
  exception when insufficient_privilege then null; end;
  update products set price = 0 where business_id = pg_temp.id('bizA');
  get diagnostics n = row_count;
  assert n = 0, 'update of another tenant must affect 0 rows';
  begin
    insert into sales_invoice_lines (business_id, invoice_id, line_no, product_id, qty, unit_price)
    values (pg_temp.id('bizB'), pg_temp.id('invB'), 1, pg_temp.id('prodA'), 1, 1);
    assert false, 'line referencing another tenant product must fail';
  exception when foreign_key_violation then null; end;
  begin
    insert into business_members (business_id, user_id, role) values (pg_temp.id('bizA'), pg_temp.id('userB'), 'admin');
    assert false, 'joining another tenant must fail';
  exception when insufficient_privilege then null; end;
end $$;

\echo '-- cross-tenant posting functions are forbidden'
do $$ begin
  begin perform public.confirm_sales_invoice(pg_temp.id('invA2')); assert false, 'confirm A invoice';
  exception when insufficient_privilege then null; end;
  begin perform public.record_customer_payment(pg_temp.id('bizA'), pg_temp.id('cashA'), 1, 'cash', pg_temp.id('invA')); assert false, 'pay A';
  exception when insufficient_privilege then null; end;
  begin perform public.adjust_stock(pg_temp.id('prodA'), -1, 'theft'); assert false, 'adjust A';
  exception when insufficient_privilege then null; end;
  begin perform public.approve_purchase_order(pg_temp.id('poA')); assert false, 'approve A PO';
  exception when insufficient_privilege then null; end;
end $$;

-- ------------------------------------------------- least privilege in A
\echo '-- salesperson: can sell, cannot adjust stock, approve or edit prices'
select pg_temp.login(current_setting('test.userS'));
select number from public.confirm_sales_invoice(pg_temp.id('invA2'));
do $$
declare n int;
begin
  assert (select number from sales_invoices where id = pg_temp.id('invA2')) = 'INV-00002', 'gapless per business';
  begin perform public.adjust_stock(pg_temp.id('prodA'), -1, 'x'); assert false, 'sales cannot adjust';
  exception when insufficient_privilege then null; end;
  update products set price = 1 where id = pg_temp.id('prodA');
  get diagnostics n = row_count;
  assert n = 0, 'sales cannot change prices';
  assert (select count(*) from audit_log) = 0, 'sales cannot read the audit log';
end $$;

-- ------------------------------------------------------------ anonymous
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
\echo '-- anonymous users see nothing and cannot post'
do $$ begin
  assert (select count(*) from products) = 0, 'anon sees no products';
  assert (select count(*) from businesses) = 0, 'anon sees no businesses';
  begin perform public.confirm_sales_invoice(gen_random_uuid()); assert false, 'anon cannot post';
  exception when insufficient_privilege then null; end;
end $$;

-- ------------------------------------------------- append-only ledgers
reset role;
\echo '-- ledgers are append-only even for the database owner'
do $$ begin
  begin delete from stock_movements; assert false, 'stock ledger delete';
  exception when insufficient_privilege then null; end;
  begin update account_transactions set amount = 1; assert false, 'cash ledger update';
  exception when insufficient_privilege then null; end;
  begin delete from sales_invoices where id = pg_temp.id('invA'); assert false, 'posted invoice delete';
  exception when insufficient_privilege then null; end;
  begin delete from audit_log; assert false, 'audit delete';
  exception when insufficient_privilege then null; end;
end $$;

\echo '== all assertions passed =='
