-- BizPilot cloud sync tests: op log ordering, idempotency, permissions per op
-- kind, invitations, append-only log, account deletion. Any failed ASSERT aborts.
\set ON_ERROR_STOP 1
\echo '== BizPilot: cloud sync tests =='

create or replace function pg_temp.login(p_user text, p_email text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_user, false), set_config('request.jwt.claim.email', p_email, false)
$$;
create or replace function pg_temp.op(p_kind text, p_args jsonb default '{}'::jsonb) returns jsonb language sql as $$
  select jsonb_build_object('id', gen_random_uuid(), 'kind', p_kind, 'v', 1, 'at', '2026-11-28T10:00:00.000', 'args', p_args)
$$;
create or replace function pg_temp.biz() returns uuid language sql as $$ select current_setting('test.biz')::uuid $$;

reset role;
insert into auth.users values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'owner@shop.test'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'seller@shop.test'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'stranger@else.test'),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'keeper@shop.test');

set role authenticated;
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000001', 'Owner@Shop.test');
select set_config('test.biz', public.create_business('Cloud Shop')::text, false);

\echo '-- owner pushes; server orders; resending is harmless'
do $$
declare r jsonb; o1 jsonb := pg_temp.op('ledger.snapshot', '{"ledger": {}}'); o2 jsonb := pg_temp.op('sale.save', '{"id": "i_1"}');
begin
  r := public.push_ops(pg_temp.biz(), jsonb_build_array(o1, o2));
  assert (r->>'accepted')::int = 2, r::text;
  r := public.push_ops(pg_temp.biz(), jsonb_build_array(o1, o2));
  assert (r->>'accepted')::int = 0 and jsonb_array_length(r->'rejected') = 0, 'idempotent resend';
  assert (select array_agg(seq order by seq) from ledger_ops where business_id = pg_temp.biz()) = array[1,2]::bigint[], 'gapless order';
  assert (select kind from ledger_ops where business_id = pg_temp.biz() and seq = 2) = 'sale.save';
  assert (select email from business_members where business_id = pg_temp.biz() and role = 'owner') = 'owner@shop.test', 'email stored lower-case';
end $$;

\echo '-- malformed ops are refused, valid ones in the same batch still land'
do $$
declare r jsonb;
begin
  r := public.push_ops(pg_temp.biz(), jsonb_build_array(
    jsonb_build_object('id', 'not-a-uuid', 'kind', 'sale.save', 'args', '{}'::jsonb),
    pg_temp.op('drop.everything'),
    jsonb_build_object('id', gen_random_uuid(), 'kind', 'sale.save', 'args', '"text"'::jsonb),
    pg_temp.op('customer.add', '{"id": "c_1", "name": "Ali"}')));
  assert (r->>'accepted')::int = 1, r::text;
  assert r->'rejected' @> '[{"reason": "invalid_id"}, {"reason": "unknown_kind"}, {"reason": "invalid_op"}]', r::text;
  begin
    perform public.push_ops(pg_temp.biz(), '{"not": "an array"}');
    assert false, 'non-array batch must fail';
  exception when sqlstate '22023' then null;
  end;
end $$;

\echo '-- a stranger can neither read nor write the log'
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000003', 'stranger@else.test');
do $$
begin
  assert (select count(*) from ledger_ops where business_id = pg_temp.biz()) = 0, 'log hidden by RLS';
  assert (select count(*) from public.my_businesses()) = 0;
  begin
    perform public.push_ops(pg_temp.biz(), jsonb_build_array(pg_temp.op('sale.save')));
    assert false, 'stranger push must fail';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.invite_member(pg_temp.biz(), 'me@else.test', 'admin');
    assert false, 'stranger cannot invite';
  exception when insufficient_privilege then null;
  end;
end $$;

\echo '-- invitations: owner invites by email; the invitee joins on sign-in'
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000001', 'owner@shop.test');
do $$
begin
  perform public.invite_member(pg_temp.biz(), ' Seller@Shop.test ', 'sales');
  perform public.invite_member(pg_temp.biz(), 'keeper@shop.test', 'inventory');
  begin
    perform public.invite_member(pg_temp.biz(), 'boss@shop.test', 'owner');
    assert false, 'a second owner cannot be invited';
  exception when sqlstate '22023' then null;
  end;
  begin
    perform public.invite_member(pg_temp.biz(), 'owner@shop.test', 'sales');
    assert false, 'existing member cannot be re-invited';
  exception when unique_violation then null;
  end;
  assert (select count(*) from public.business_team(pg_temp.biz()) where status = 'invited') = 2;
end $$;

select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000002', 'seller@shop.test');
do $$
declare r jsonb;
begin
  assert public.accept_invitations() = 1;
  assert (select role from public.my_businesses() where id = pg_temp.biz()) = 'sales';
  assert (select count(*) from ledger_ops where business_id = pg_temp.biz()) = 3, 'member reads the whole log';
  -- per-op permissions
  r := public.push_ops(pg_temp.biz(), jsonb_build_array(
    pg_temp.op('sale.save', '{"id": "i_2"}'),
    pg_temp.op('stock.adjust'),
    pg_temp.op('po.approve'),
    pg_temp.op('ledger.snapshot', '{"ledger": {}}')));
  assert (r->>'accepted')::int = 1, r::text;
  assert jsonb_array_length(r->'rejected') = 3 and not (r->'rejected' @> '[{"reason": "unknown_kind"}]'), r::text;
  -- the log is append-only, even for members
  update ledger_ops set kind = 'x' where business_id = pg_temp.biz();
  delete from ledger_ops where business_id = pg_temp.biz();
  perform set_config('bizpilot.purge', 'on', false);
  delete from ledger_ops where business_id = pg_temp.biz();
  perform set_config('bizpilot.purge', 'off', false);
  assert (select count(*) from ledger_ops where business_id = pg_temp.biz() and kind <> 'x') = 4, 'nothing changed';
  begin
    perform public.remove_member(pg_temp.biz(), 'owner@shop.test');
    assert false, 'sales cannot manage the team';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.business_team(pg_temp.biz()) where status = 'invited') = 0, 'only managers see invitations';
end $$;

select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000004', 'keeper@shop.test');
do $$
declare r jsonb;
begin
  assert public.accept_invitations() = 1;
  r := public.push_ops(pg_temp.biz(), jsonb_build_array(pg_temp.op('stock.count'), pg_temp.op('product.add', '{"id": "p_1"}')));
  assert (r->>'accepted')::int = 2, 'inventory staff count stock and add products: ' || r::text;
end $$;

\echo '-- even the database owner cannot rewrite history'
reset role;
do $$
begin
  begin
    update ledger_ops set kind = 'x';
    assert false, 'update must fail';
  exception when insufficient_privilege then null;
  end;
end $$;
set role authenticated;

\echo '-- removing a member cuts access at once'
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000001', 'owner@shop.test');
do $$
begin
  begin
    perform public.remove_member(pg_temp.biz(), 'owner@shop.test');
    assert false, 'owner cannot be removed';
  exception when insufficient_privilege then null;
  end;
  perform public.remove_member(pg_temp.biz(), 'seller@shop.test');
end $$;
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000002', 'seller@shop.test');
do $$
begin
  assert (select count(*) from ledger_ops where business_id = pg_temp.biz()) = 0, 'removed member reads nothing';
end $$;

\echo '-- account deletion removes the owner, their business and all of its data'
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000003', 'stranger@else.test');
select set_config('test.other', public.create_business('Other Co')::text, false);
select public.push_ops(current_setting('test.other')::uuid, jsonb_build_array(pg_temp.op('customer.add', '{"id": "c_9"}')));
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000001', 'owner@shop.test');
select public.delete_my_account();
reset role;
do $$
begin
  assert not exists (select 1 from businesses where id = pg_temp.biz()), 'business deleted';
  assert not exists (select 1 from ledger_ops where business_id = pg_temp.biz()), 'ops deleted';
  assert not exists (select 1 from business_members where business_id = pg_temp.biz()), 'members deleted';
  assert not exists (select 1 from audit_log where business_id = pg_temp.biz()), 'audit trail of the business deleted';
  assert not exists (select 1 from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'sign-in account deleted';
  assert (select count(*) from ledger_ops where business_id = current_setting('test.other')::uuid) = 1, 'other businesses untouched';
  assert exists (select 1 from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000003');
end $$;

\echo '== all sync assertions passed =='

\echo '-- app update control: readable by anyone, writable by no one from the app'
set role anon;
do $$
begin
  assert (select count(*) from app_config) = 3, 'anon reads app_config';
end $$;
set role authenticated;
select pg_temp.login('aaaaaaaa-0000-0000-0000-000000000003', 'stranger@else.test');
do $$
begin
  update app_config set min_build = 999;
  assert (select max(min_build) from app_config) = 0, 'members cannot force updates';
  begin
    insert into app_config (platform) values ('web');
    assert false, 'no inserts from the app';
  exception when insufficient_privilege or unique_violation then null;
  end;
end $$;

\echo '-- live sync: new ops are published to Realtime'
reset role;
do $$
begin
  assert exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'ledger_ops');
end $$;
\echo '== all update/realtime assertions passed =='
