-- BizPilot: posting functions (the only writers of ledgers).
-- Each runs in one transaction, checks permission explicitly, locks the
-- document, validates the state transition, writes ledger rows and returns.
-- Rounding: round(numeric, 2) in Postgres is half-away-from-zero, matching
-- bizpilot_calc's roundHalfAway (docs/03-CALCULATIONS.md §1).

create or replace function public._require(p_business uuid, p_permission text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission(p_business, p_permission) then
    raise exception 'forbidden: %', p_permission using errcode = '42501';
  end if;
end;
$$;

-- --------------------------------------------------------------- sales
create or replace function public.confirm_sales_invoice(p_invoice_id uuid)
returns public.sales_invoices
language plpgsql security definer set search_path = public
as $$
declare
  inv  public.sales_invoices;
  biz  public.businesses;
  v_after_sum numeric;
  v_disc_cents bigint;
  v_short text;
begin
  select * into inv from public.sales_invoices where id = p_invoice_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public._require(inv.business_id, 'sales.post');
  if inv.status <> 'draft' then raise exception 'invalid_state' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.sales_invoice_lines where invoice_id = inv.id) then
    raise exception 'empty_invoice' using errcode = 'P0001';
  end if;
  select * into biz from public.businesses where id = inv.business_id;

  -- Lock products, then check stock.
  perform 1 from public.products
   where id in (select product_id from public.sales_invoice_lines where invoice_id = inv.id)
   order by id for update;
  if not biz.allow_negative_stock then
    select p.name into v_short
      from (select product_id, sum(qty) q from public.sales_invoice_lines
             where invoice_id = inv.id group by product_id) n
      join public.products p on p.id = n.product_id
     where p.on_hand < n.q
     limit 1;
    if v_short is not null then
      raise exception 'insufficient_stock: %', v_short using errcode = 'P0001';
    end if;
  end if;

  -- Line gross, line discount, cost snapshot.
  update public.sales_invoice_lines l
     set unit_cost = p.avg_cost,
         gross = round(l.qty * l.unit_price, 2),
         line_discount = round(round(l.qty * l.unit_price, 2) * l.discount, 2),
         cost = round(l.qty * p.avg_cost, 2)
    from public.products p
   where p.id = l.product_id and l.invoice_id = inv.id;

  -- Invoice discount: pro-rata, largest remainder (sums exactly).
  select coalesce(sum(gross - line_discount), 0) into v_after_sum
    from public.sales_invoice_lines where invoice_id = inv.id;
  v_disc_cents := round(least(inv.invoice_discount, v_after_sum) * 100);
  with raw as (
    select id, line_no,
           case when v_after_sum = 0 then 0
                else v_disc_cents * (gross - line_discount) / v_after_sum end as rc
      from public.sales_invoice_lines where invoice_id = inv.id
  ), fl as (
    select id, line_no, floor(rc) as f, rc - floor(rc) as rem from raw
  ), residue as (
    select v_disc_cents - coalesce(sum(f), 0)::bigint as r from fl
  ), ranked as (
    select fl.*, row_number() over (order by rem desc, line_no) as rn from fl
  )
  update public.sales_invoice_lines l
     set invoice_discount_alloc = (r.f + case when r.rn <= (select residue.r from residue) then 1 else 0 end) / 100.0
    from ranked r
   where r.id = l.id;

  -- Tax by business tax mode; KPIs are always tax-exclusive.
  update public.sales_invoice_lines l
     set net = case biz.tax_mode
                 when 'inclusive' then round((gross - line_discount - invoice_discount_alloc) / (1 + biz.tax_rate), 2)
                 else gross - line_discount - invoice_discount_alloc end,
         gross_ex_tax = case biz.tax_mode
                 when 'inclusive' then round(gross / (1 + biz.tax_rate), 2)
                 else gross end
   where invoice_id = inv.id;
  update public.sales_invoice_lines l
     set tax = case biz.tax_mode
                 when 'none' then 0
                 when 'exclusive' then round(net * biz.tax_rate, 2)
                 else (gross - line_discount - invoice_discount_alloc) - net end
   where invoice_id = inv.id;
  update public.sales_invoice_lines set total = net + tax where invoice_id = inv.id;

  -- Stock out at the snapshot cost.
  insert into public.stock_movements (business_id, product_id, movement_date, type, qty, unit_cost, ref_id)
  select inv.business_id, product_id, inv.invoice_date, 'sale', -qty, unit_cost, inv.id
    from public.sales_invoice_lines where invoice_id = inv.id;
  perform set_config('bizpilot.posting', 'on', true);
  update public.products p set on_hand = p.on_hand - n.q
    from (select product_id, sum(qty) q from public.sales_invoice_lines
           where invoice_id = inv.id group by product_id) n
   where p.id = n.product_id;
  perform set_config('bizpilot.posting', 'off', true);

  -- Freeze totals, number, status. Revenue is recognised here, once.
  update public.sales_invoices i
     set gross = t.gross, discount = t.gross - t.net, net = t.net, tax = t.tax,
         total = t.total, cost = t.cost,
         number = public.next_document_number(inv.business_id, 'INV'),
         status = 'confirmed', confirmed_at = now()
    from (select sum(gross_ex_tax) gross, sum(net) net, sum(tax) tax, sum(total) total, sum(cost) cost
            from public.sales_invoice_lines where invoice_id = inv.id) t
   where i.id = inv.id
  returning i.* into inv;
  return inv;
end;
$$;

-- Customer payment: one invoice, or the customer's open invoices oldest-first.
-- Payments move cash and receivables only; they never create revenue.
create or replace function public.record_customer_payment(
  p_business_id uuid,
  p_account_id uuid,
  p_amount numeric,
  p_method text default 'cash',
  p_invoice_id uuid default null,
  p_customer_id uuid default null,
  p_date date default current_date,
  p_idempotency_key text default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_payment uuid;
  v_remaining numeric := p_amount;
  v_take numeric;
  r record;
begin
  perform public._require(p_business_id, 'payments.receive');
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if p_idempotency_key is not null then
    select id into v_payment from public.payments
     where business_id = p_business_id and idempotency_key = p_idempotency_key;
    if found then return v_payment; end if;
  end if;
  if not exists (select 1 from public.cash_accounts where id = p_account_id and business_id = p_business_id) then
    raise exception 'account_required' using errcode = 'P0001';
  end if;

  insert into public.payments (business_id, direction, party_id, account_id, method, amount, payment_date, idempotency_key)
  values (p_business_id, 'in', p_customer_id, p_account_id, p_method, p_amount, p_date, p_idempotency_key)
  returning id into v_payment;

  for r in
    select id, total - paid - returned_value as balance
      from public.sales_invoices
     where business_id = p_business_id
       and status = 'confirmed'
       and total - paid - returned_value > 0
       and (case when p_invoice_id is not null then id = p_invoice_id
                 else customer_id is not distinct from p_customer_id end)
     order by invoice_date, number
     for update
  loop
    exit when v_remaining <= 0;
    v_take := least(v_remaining, r.balance);
    update public.sales_invoices set paid = paid + v_take where id = r.id;
    insert into public.payment_allocations (business_id, payment_id, document_id, amount)
    values (p_business_id, v_payment, r.id, v_take);
    v_remaining := v_remaining - v_take;
  end loop;

  if v_remaining = p_amount then raise exception 'nothing_to_pay' using errcode = 'P0001'; end if;
  if v_remaining > 0 then raise exception 'overpayment' using errcode = 'P0001'; end if;

  insert into public.account_transactions (business_id, account_id, txn_date, amount, kind, ref_id)
  values (p_business_id, p_account_id, p_date, p_amount, 'customer_payment', v_payment);
  return v_payment;
end;
$$;

-- ---------------------------------------------------------- purchasing
create or replace function public.create_purchase_order(
  p_business_id uuid, p_supplier_id uuid, p_lines jsonb, p_from_advisor boolean default false
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_po uuid;
begin
  perform public._require(p_business_id, 'purchasing.write');
  if jsonb_array_length(coalesce(p_lines, '[]'::jsonb)) = 0 then
    raise exception 'empty_order' using errcode = 'P0001';
  end if;
  insert into public.purchase_orders (business_id, number, supplier_id, from_advisor)
  values (p_business_id, public.next_document_number(p_business_id, 'PO'), p_supplier_id, p_from_advisor)
  returning id into v_po;
  insert into public.purchase_order_lines (business_id, po_id, product_id, qty, unit_cost)
  select p_business_id, v_po, (x->>'product_id')::uuid, (x->>'qty')::numeric, (x->>'unit_cost')::numeric
    from jsonb_array_elements(p_lines) x;
  return v_po;
end;
$$;

-- Approval is a separate permission. Nothing is sent to the supplier.
create or replace function public.approve_purchase_order(p_po_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  po public.purchase_orders;
begin
  select * into po from public.purchase_orders where id = p_po_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public._require(po.business_id, 'purchasing.approve');
  if po.status <> 'draft' then raise exception 'invalid_state' using errcode = 'P0001'; end if;
  update public.purchase_orders set status = 'approved', approved_by = auth.uid() where id = po.id;
end;
$$;

-- Receiving: stock in, moving weighted-average cost updated per line.
create or replace function public.receive_purchase_order(p_po_id uuid, p_date date default current_date)
returns void language plpgsql security definer set search_path = public as $$
declare
  po public.purchase_orders;
  l  record;
  p  public.products;
  q  numeric;
begin
  select * into po from public.purchase_orders where id = p_po_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public._require(po.business_id, 'purchasing.receive');
  if po.status <> 'approved' then raise exception 'invalid_state' using errcode = 'P0001'; end if;
  perform set_config('bizpilot.posting', 'on', true);
  for l in select * from public.purchase_order_lines where po_id = po.id order by id for update loop
    q := l.qty - l.received_qty;
    continue when q <= 0;
    select * into p from public.products where id = l.product_id for update;
    update public.products
       set avg_cost = case when p.on_hand <= 0 then round(l.unit_cost, 4)
                           else round((p.on_hand * p.avg_cost + q * l.unit_cost) / (p.on_hand + q), 4) end,
           on_hand = on_hand + q
     where id = p.id;
    insert into public.stock_movements (business_id, product_id, movement_date, type, qty, unit_cost, ref_id)
    values (po.business_id, p.id, p_date, 'purchase_receipt', q, l.unit_cost, po.id);
    update public.purchase_order_lines set received_qty = received_qty + q where id = l.id;
  end loop;
  perform set_config('bizpilot.posting', 'off', true);
  update public.purchase_orders set status = 'received', received_date = p_date where id = po.id;
end;
$$;

-- ------------------------------------------------------------ inventory
create or replace function public.adjust_stock(
  p_product_id uuid, p_delta numeric, p_reason text, p_date date default current_date
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  p public.products;
  b public.businesses;
  v_id uuid;
begin
  select * into p from public.products where id = p_product_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public._require(p.business_id, 'inventory.adjust');
  if p_delta is null or p_delta = 0 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = 'P0001'; end if;
  select * into b from public.businesses where id = p.business_id;
  if not b.allow_negative_stock and p.on_hand + p_delta < 0 then
    raise exception 'insufficient_stock: %', p.name using errcode = 'P0001';
  end if;
  insert into public.stock_movements (business_id, product_id, movement_date, type, qty, unit_cost, reason)
  values (p.business_id, p.id, p_date, 'adjustment', p_delta, p.avg_cost, p_reason)
  returning id into v_id;
  perform set_config('bizpilot.posting', 'on', true);
  update public.products set on_hand = on_hand + p_delta where id = p.id;
  perform set_config('bizpilot.posting', 'off', true);
  return v_id;
end;
$$;

-- ------------------------------------------------------------- finance
create or replace function public.record_expense(
  p_business_id uuid, p_account_id uuid, p_category text, p_amount numeric,
  p_date date default current_date, p_note text default ''
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  perform public._require(p_business_id, 'finance.write');
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  insert into public.expenses (business_id, expense_date, category, account_id, amount, note)
  values (p_business_id, p_date, p_category, p_account_id, p_amount, p_note)
  returning id into v_id;
  insert into public.account_transactions (business_id, account_id, txn_date, amount, kind, ref_id, memo)
  values (p_business_id, p_account_id, p_date, -p_amount, 'expense', v_id, p_note);
  return v_id;
end;
$$;

-- Reconciliation check used by CI and the nightly job: ledger sum vs balance.
create or replace function public.stock_reconciliation(p_business_id uuid)
returns table (product_id uuid, on_hand numeric, ledger_sum numeric)
language sql stable security definer set search_path = public as $$
  select p.id, p.on_hand, coalesce(sum(m.qty), 0)
    from public.products p
    left join public.stock_movements m on m.product_id = p.id
   where p.business_id = p_business_id
     and p_business_id in (select public.my_business_ids())
   group by p.id, p.on_hand
  having p.on_hand <> coalesce(sum(m.qty), 0)
$$;

-- Execution rights: signed-in users only (functions check permissions).
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.create_business(text, text, text)',
    'public.confirm_sales_invoice(uuid)',
    'public.record_customer_payment(uuid, uuid, numeric, text, uuid, uuid, date, text)',
    'public.create_purchase_order(uuid, uuid, jsonb, boolean)',
    'public.approve_purchase_order(uuid)',
    'public.receive_purchase_order(uuid, date)',
    'public.adjust_stock(uuid, numeric, text, date)',
    'public.record_expense(uuid, uuid, text, numeric, date, text)',
    'public.stock_reconciliation(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
revoke all on function public._require(uuid, text) from public, anon, authenticated;
