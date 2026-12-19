-- Signup may name the user's organization (metadata.org_name); otherwise "<name>'s Company".
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_name text; v_org_name text;
begin
  v_name := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''), split_part(new.email,'@',1));
  v_org_name := coalesce(nullif(left(trim(new.raw_user_meta_data->>'org_name'), 120),''), v_name || '''s Company');
  insert into public.profiles(id, owner_id, email, full_name) values (new.id, new.id, new.email, left(v_name, 120));
  insert into public.user_settings(owner_id) values (new.id);
  if coalesce((new.raw_user_meta_data->>'skip_org')::boolean, false) then return new; end if;
  insert into public.organizations(owner_id, name) values (new.id, v_org_name) returning id into v_org;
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
