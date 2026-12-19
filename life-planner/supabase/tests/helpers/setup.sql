-- Shared helpers loaded by every test file (inside the test transaction).
create schema if not exists tests;

create or replace function tests.create_user(p_email text, p_name text default null) returns uuid
language plpgsql security definer as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (v, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
          jsonb_build_object('full_name', coalesce(p_name, split_part(p_email,'@',1))), now(), now());
  return v;
end $$;

create or replace function tests.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create or replace function tests.logout() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;

create or replace function tests.org_of(p_user uuid) returns uuid language sql security definer as $$
  select id from public.organizations where owner_id = p_user order by created_at limit 1
$$;

create or replace function tests.dept(p_org uuid, p_code text) returns uuid language sql security definer as $$
  select id from public.departments where org_id = p_org and code = p_code
$$;

grant usage on schema tests to authenticated;
grant execute on all functions in schema tests to authenticated;
